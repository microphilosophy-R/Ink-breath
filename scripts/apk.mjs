// Small, dependency-free Android host. Only the JDK and Android SDK are needed.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

const { version } = pkg

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
if (!sdk) throw Error('Set ANDROID_HOME to the SDK with platforms;android-36 and build-tools;35.0.0')
const platform = join(sdk, 'platforms/android-36/android.jar')
const tools = join(sdk, 'build-tools/35.0.0')
const tool = name => join(tools, name + (process.platform === 'win32' ? '.exe' : ''))
const java = name => process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', name) : name
const run = (exe, ...args) => execFileSync(exe, args, { stdio: 'inherit', windowsHide: true })
const signing = join(tools, 'lib/apksigner.jar')
const src = 'android/app/src/main'
const release = process.argv.includes('--release')
const alias = release ? 'ink-and-breath' : 'androiddebugkey'
const key = release ? process.env.INK_KEYSTORE : resolve('output/debug.keystore')
if (release && (!key || !existsSync(key) || !process.env.INK_KEY_PASSWORD)) {
  throw Error('Release requires INK_KEYSTORE and INK_KEY_PASSWORD. See README.md.')
}

mkdirSync('output', { recursive: true })
const build = mkdtempSync(resolve('output/apk-build-'))
const classes = join(build, 'classes')
const dex = join(build, 'dex')
const generated = join(build, 'generated')
const resources = join(build, 'resources.zip')
const unsigned = join(build, 'unsigned.apk')
const aligned = join(build, 'aligned.apk')
const apk = resolve('output/Ink-Breath-' + version + (release ? '' : '-debug') + '.apk')
for (const dir of [classes, dex, generated]) mkdirSync(dir)

run(tool('aapt2'), 'compile', '--dir', join(src, 'res'), '-o', resources)
run(tool('aapt2'), 'link', '-o', unsigned, '--manifest', join(src, 'AndroidManifest.xml'),
  '-I', platform, '--java', generated, '--version-code', '4', '--version-name', version,
  resources)
const sources = dir => readdirSync(dir, { recursive: true })
  .filter(file => file.endsWith('.java')).map(file => join(dir, file))
run(java('javac'), '-encoding', 'UTF-8', '--release', '8', '-classpath', platform, '-d', classes,
  ...sources(join(src, 'java')), ...sources(generated))
const jar = join(build, 'app.jar')
run(java('jar'), 'cf', jar, '-C', classes, '.')
run(java('java'), '-cp', join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8',
  '--release', '--min-api', '29', '--lib', platform, '--output', dex, jar)
// Windows aapt2 -A can leave literal backslashes in nested asset entries.
// jar normalizes separators so Android's AssetManager can always find them.
// The web-only wiki is an embedded page. Android blocks all frames.
const webOnly = join('docs', 'wiki', 'index.html')
cpSync('dist', join(build, 'assets'), {
  recursive: true, filter: source => relative('dist', source) !== webOnly
})
run(java('jar'), 'uf', unsigned, '-C', dex, 'classes.dex', '-C', build, 'assets')
const entries = execFileSync(java('jar'), ['tf', unsigned], { encoding: 'utf8' }).split(/\r?\n/)
for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue
  const asset = relative('dist', join(file.parentPath, file.name))
  if (asset === webOnly) continue
  const path = asset.replaceAll('\\', '/')
  if (!entries.includes('assets/' + path)) throw Error('Missing Android asset: ' + path)
}
run(tool('zipalign'), '-f', '4', unsigned, aligned)

if (!release) {
  process.env.INK_KEY_PASSWORD = 'android'
  if (!existsSync(key)) run(java('keytool'), '-genkeypair', '-keystore', key, '-storepass:env',
    'INK_KEY_PASSWORD', '-alias', alias, '-dname', 'CN=Android Debug', '-keyalg', 'RSA',
    '-keysize', '2048', '-validity', '10000', '-noprompt')
}
run(java('java'), '-jar', signing, 'sign', '--ks', key, '--ks-key-alias', alias,
  '--ks-pass', 'env:INK_KEY_PASSWORD', '--v4-signing-enabled', 'false', '--out', apk, aligned)
run(java('java'), '-jar', signing, 'verify', '--verbose', '--print-certs', apk)
run(tool('zipalign'), '-c', '4', apk)
const hash = createHash('sha256').update(readFileSync(apk)).digest('hex')
writeFileSync(apk + '.sha256', hash + '  ' + basename(apk) + '\n', 'utf8')
console.log(apk, hash)
