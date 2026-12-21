import test from 'node:test'
import assert from 'node:assert/strict'
import { brushName, initialLanguage, setupLanguage } from '../src/language.ts'

test('the saved language wins, then the device locale, with English as fallback', () => {
  assert.equal(initialLanguage('en', 'zh-CN'), 'en')
  assert.equal(initialLanguage('zh-CN', 'en-US'), 'zh-CN')
  assert.equal(initialLanguage(null, 'zh-Hans-CN'), 'zh-CN')
  assert.equal(initialLanguage('invalid', 'zh'), 'zh-CN')
  assert.equal(initialLanguage(null, 'fr-FR'), 'en')
})

function page(test, storage) {
  const text = { nodeType: 3, textContent: 'Ink ' }
  const child = { nodeType: 1, textContent: '45%' }
  const label = { dataset: { zh: '墨量' }, childNodes: [text, child] }
  const document = { documentElement: {}, querySelectorAll: () => [label] }
  const globals = { document, localStorage: storage, navigator: { language: 'en-US' }, Node: { TEXT_NODE: 3 } }
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    test.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name])
  }
  const button = { setAttribute() {} }
  const names = []
  setupLanguage(button, () => names.push(brushName('Natural')))
  return { button, text, child, names, root: document.documentElement }
}

test('switching updates static and dynamic labels in place and remembers the choice', t => {
  const values = new Map()
  const { button, text, child, names, root } = page(t, { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) })
  assert.equal(button.textContent, '中文')
  button.onclick()
  assert.equal(root.lang, 'zh-CN')
  assert.equal(text.textContent, '墨量')
  assert.equal(button.textContent, 'EN')
  assert.equal(values.get('ink-and-breath.language'), 'zh-CN')
  child.textContent = '25%'
  button.onclick()
  assert.equal(root.lang, 'en')
  assert.equal(text.textContent, 'Ink ')
  assert.equal(child.textContent, '25%')
  assert.deepEqual(names, ['Natural', '自然笔', 'Natural'])
  assert.equal(values.get('ink-and-breath.language'), 'en')
})

test('blocked storage still allows switching for this session', t => {
  const blocked = () => { throw new Error('Storage disabled') }
  const { button, root } = page(t, { getItem: blocked, setItem: blocked })
  assert.equal(root.lang, 'en')
  button.onclick()
  assert.equal(root.lang, 'zh-CN')
  assert.equal(brushName('Physical'), '仿真笔')
})
