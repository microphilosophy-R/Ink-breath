/// <reference types="vite/client" />
import { paint } from '../../src/ink.ts'
import { scripts, characters, study, type Character, type Script } from '../../src/studies.ts'
import { catalogue } from './catalogue.ts'

const assets = import.meta.glob<string>('../style-assets/*/*.{jpg,png}', { eager: true, query: '?inline', import: 'default' })
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const words = {
  mountain: ['山', 'shān', 'Mountain'], person: ['人', 'rén', 'Person'], water: ['水', 'shuǐ', 'Water']
}
const modes = {
  guided: ['Guided study', '笔法与结体'],
  brush: ['Brush only', '仅笔法'],
  first: ['First study', '初版对照']
} as const
type Mode = keyof typeof modes
let mode: Mode = 'guided'
let character: Character = 'mountain'
let paths = false
let lang: 0 | 1 = 0
const say = (en: string, zh: string) => lang ? zh : en
const modal = $<HTMLDialogElement>('dialog')
const images = new Map<string, HTMLImageElement>()
const desk = window.frameElement?.id === 'wiki-frame' ? window.frameElement as HTMLIFrameElement : null
let selected = scripts.find(key => key === desk?.dataset.script) ?? 'regular'

function selectPractice(script: Script) {
  if (!desk) return
  selected = script
  desk.dataset.glyph = words[character][0]
  desk.dataset.script = script
  desk.dataset.scriptName = lang ? catalogue[script].han : catalogue[script].name
  desk.lang = lang ? 'zh-CN' : 'en'
  desk.dispatchEvent(new Event('wiki-selection'))
}

function photo(name: string) {
  const url = assets['../style-assets/' + name]
  if (!url) throw Error('Missing study image ' + name)
  if (!images.has(name)) {
    const img = new Image()
    img.src = url
    images.set(name, img)
  }
  return images.get(name)!
}

const canvas = (label: string) => `<canvas role="img" width="640" height="640" aria-label="${label}"></canvas>`
const heading = (script: Script) => {
  const s = catalogue[script]
  return `<span lang="zh">${s.han}</span> ${s.name} <i>${s.reading}</i>`
}
const caption = (script: Script) => {
  const s = catalogue[script]
  const phrase = s.specimens[character].phrase.replace(words[character][0], '<b>$&</b>')
  return `${s.work[lang]} <span class="phrase" lang="zh">${phrase}</span>`
}

// Keep the native tones and aspect ratio. A second view shows the selected
// character in its actual surroundings, even near a page or scroll edge.
async function specimen(c: HTMLCanvasElement, script: Script, context = false, key = character) {
  const { file, box: [x,y,w,h] } = catalogue[script].specimens[key]
  const img = photo(script + '/' + file)
  await img.decode()
  const ctx = c.getContext('2d')!
  const size = c.width
  const span = Math.max(w,h)
  if (!context) {
    const scale = size / span
    ctx.drawImage(img,x,y,w,h,(size-w*scale)/2,(size-h*scale)/2,w*scale,h*scale)
    return
  }
  const side = Math.min(span * 3.2, img.width, img.height)
  const left = Math.min(img.width - side, Math.max(0,x + (w-side)/2))
  const top = Math.min(img.height - side, Math.max(0,y + (h-side)/2))
  ctx.drawImage(img,left,top,side,side,0,0,size,size)
  ctx.scale(size/side,size/side)
  ctx.strokeStyle = '#ee6342'
  ctx.lineWidth = 5 * side/size
  ctx.strokeRect(x-left,y-top,w,h)
}

function pathOverlay(ctx: CanvasRenderingContext2D, marks: ReturnType<typeof study>) {
  ctx.save()
  ctx.lineCap = 'round'
  for (const line of marks) {
    ctx.beginPath()
    for (const p of line) ctx.lineTo(p.x,p.y)
    ctx.strokeStyle = '#fff7dd'
    ctx.lineWidth = 7
    ctx.stroke()
    ctx.strokeStyle = '#ce4028'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(line[0].x,line[0].y,9,0,2*Math.PI)
    ctx.fillStyle = '#ce4028'
    ctx.fill()
  }
  ctx.restore()
}

// One cached dry sheet per example. Switching language or opening a detail
// need not repaint the 94 bristles of every stroke.
const cache = new Map<string, HTMLCanvasElement>()
function renderInk(c: HTMLCanvasElement, script: Script, key = character) {
  const id = key + mode + script
  const ctx = c.getContext('2d')!
  if (mode === 'first') {
    const img = photo('first-study/' + script + '-' + key + '.png')
    void img.decode().then(() => ctx.drawImage(img,0,0,c.width,c.height))
    return
  }
  const marks = study(key,script,mode === 'guided')
  if (!cache.has(id)) {
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = 640
    marks.forEach((line,i) => paint(sheet.getContext('2d')!,line,i+3))
    cache.set(id,sheet)
  }
  ctx.drawImage(cache.get(id)!,0,0)
  if (paths) pathOverlay(ctx,marks)
}

function pair(script: Script, key = character) {
  const name = catalogue[script].han + ' ' + words[key][0]
  const source = script === 'running' ? say('Ink on paper','墨迹') : say('Rubbing','拓本')
  const result = mode === 'first' ? modes.first[lang] : say('Assisted', '辅助试写')
  return `<span class="pair">
    <span class="art">${canvas(name + ' ' + source)}<small>${source}</small></span>
    <span class="ink">${canvas(name + ' ' + result)}<small>${result}</small></span>
  </span>`
}
function drawPair(parent: Element, script: Script, key = character) {
  void specimen(parent.querySelector('.art canvas')!, script, false, key)
  renderInk(parent.querySelector('.ink canvas')!, script, key)
}

function overview() {
  modal.classList.add('overview')
  const details = $('#details')
  details.innerHTML = `<div class="meta">Ink &amp; Breath　/　书法图鉴</div>
    <h2 id="zoomtitle">${say('Nine comparisons','九组对照')} · ${modes[mode][lang]}</h2>
    <div class="atlas">
      ${scripts.map(script => `<div><h3>${heading(script)}</h3>
        <div class="legend"><span>${say('Artwork','原作')}</span><span>${mode === 'first' ? modes.first[lang] : say('Assisted','辅助试写')}</span></div>
        ${characters.map(key => `<button data-select="${key}" aria-label="${words[key][0]} ${catalogue[script].name}">${pair(script,key)}</button>`).join('')}
        <p>${catalogue[script].work[lang]}</p></div>`).join('')}
    </div>
    <p class="muted">${say('Choose a pair to study that character.', '点击任意一组，回到该字的三体对照。')}</p>`
  scripts.forEach((script,i) => {
    const column = details.querySelectorAll('.atlas > div')[i]
    characters.forEach((key,j) => {
      const button = column.querySelectorAll('button')[j]
      drawPair(button,script,key)
      button.onclick = () => {
        modal.close()
        character = key
        selected = script
        compare()
        notes()
        $('.choices [aria-pressed=true]').focus()
      }
    })
  })
  modal.showModal()
  modal.scrollTop = 0
}

function enlarge(script: Script) {
  selectPractice(script)
  const entry = catalogue[script].specimens[character]
  $('#details').innerHTML = `<h2 id="zoomtitle">${heading(script)}</h2>
    <p class="muted">${caption(script)} · ${modes[mode][lang]}</p>
    ${pair(script)}
    <h3>${entry.feature[lang]}</h3><p>${entry.look[lang]}</p>
    <p>${reflection(script)}</p>`
  drawPair($('#details'),script)
  modal.showModal()
  modal.scrollTop = 0
}

function reflection(script: Script) {
  if (mode === 'first') return say('The first study varied contact width on one shared path. The three silhouettes stayed close together.',
    '初版在同一条路径上改变笔画粗细，三种书体的外形仍十分相近。')
  if (mode === 'brush') return catalogue[script].specimens[character].brush[lang]
  return catalogue[script].specimens[character].gap[lang]
}

function describe() {
  const text = {
    guided: say('Each script has its own practice path. The brush controls the weight and release. Select a pair to enlarge it.',
      '三种书体各用一套示范路径，笔刷负责提按与收锋。点击任意一组可放大对照。'),
    brush: say('All three brushes follow the same lesson path at the same speed. Only contact width and tip shape change.',
      '三种笔刷沿同一条路径匀速书写，只改变触纸宽度与笔锋形状。'),
    first: say('Original previews at 100% assistance. The first study kept the same proportions, so the silhouettes looked much alike.',
      '初版 100% 辅助效果原图。三种书体沿用同一结体，轮廓十分相近。')
  }
  $('.method').textContent = text[mode] + (paths && mode !== 'first' ? say(' Red dots mark the starts.', '红点表示起笔。') : '')
}

function compare() {
  selectPractice(selected)
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-character]')) {
    el.setAttribute('aria-pressed', String(el.dataset.character === character))
  }
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    el.setAttribute('aria-pressed', String(el.dataset.mode === mode))
  }
  const toggle = $<HTMLButtonElement>('.paths')
  toggle.disabled = mode === 'first'
  toggle.setAttribute('aria-pressed', String(paths && mode !== 'first'))
  describe()
  const plates = $('.plates')
  plates.innerHTML = scripts.map((script,i) => {
    const s = catalogue[script], entry = s.specimens[character]
    return `<article>
      <h2><sup>0${i+1}</sup>${heading(script)}</h2>
      <button class="enlarge" aria-label="${say('Enlarge','放大')} ${s.han} ${words[character][0]}">${pair(script)}</button>
      <div class="finding">
        <h3>${entry.feature[lang]}</h3><p>${entry.look[lang]}</p>
        <div class="actions">
          <a href="#${script}">${say('Study','读帖')} · ${s.work[lang]} ↓</a>
          ${desk ? `<button data-practice="${script}">${say('Practice ' + s.name, '临写' + s.han)} →</button>` : ''}
        </div>
      </div></article>`
  }).join('')
  scripts.forEach((script,i) => {
    const button = plates.querySelectorAll<HTMLButtonElement>('.enlarge')[i]
    button.onclick = () => enlarge(script)
    if (desk) $<HTMLButtonElement>(`[data-practice="${script}"]`).onclick = () => {
      selectPractice(script)
      desk.dispatchEvent(new Event('wiki-practice'))
    }
    drawPair(button,script)
  })
}

function notes() {
  $('#notes').innerHTML = `<h2 class="section">${say('Reading the works','读帖笔记')}</h2>
    <p class="preface">${say('Read the inscriptions from top to bottom, moving left to the next column. The two stone rubbings show pale strokes on dark paper. The handscroll shows ink on paper.',
    '从上往下读，读完一列再向左移。《多宝塔碑》和《曹全碑》是拓本，黑地白字。《兰亭序》所示为纸本墨迹。')}</p>`
    + scripts.map((script,i) => {
      const s = catalogue[script], entry = s.specimens[character]
      return `<article id="${script}">
        <figure>${canvas(caption(script).replace(/<[^>]+>/g,''))}<figcaption>${caption(script)}</figcaption></figure>
        <div><div class="meta">0${i+1} / ${s.han} · ${s.reading}</div>
          <h3>${s.work[lang]}</h3><p>${s.history[lang]}</p>
          <p class="term">${s.technique[lang]}</p></div>
        <div class="review"><h4>${say('What the study captures','试写对照')}</h4><p>${reflection(script)}</p>
          <h4>${say('Try it','动笔试试')} · ${words[character][0]} ${words[character][1]}</h4><p>${entry.practice[lang]}</p></div>
      </article>`
    }).join('')
  scripts.forEach(script => { void specimen($('#' + script + ' canvas'), script, true) })
}

function page() {
  document.documentElement.lang = lang ? 'zh-Hans' : 'en'
  document.title = say('Three scripts · Ink & Breath', '书法图鉴 · 墨韵')
  const nav = $('nav')
  nav.innerHTML = `<button class="all">${say('All nine','九组对照')}</button>
    <a href="#notes">${say('Field notes','读帖笔记')}</a>
    <a href="#sources">${say('Sources','出处')}</a><button class="language">${say('中文','English')}</button>`
  $('.all').onclick = overview
  $('.language').onclick = () => { lang = lang ? 0 : 1; page(); $('.language').focus({ preventScroll: true }) }
  $('#title').innerHTML = `<div class="meta">${say('Calligraphy wiki　/　书法图鉴', '书法图鉴　/　Calligraphy wiki')}</div>
    <h1>${say('One character, three scripts','一字三体')}</h1>`
  if (desk) $('#title .meta').replaceWith(nav)
  $('.choices').setAttribute('aria-label',say('Character','选字'))
  $('.choices').innerHTML = characters.map(key => {
    const [han, reading, name] = words[key]
    return `<button data-character="${key}"><span lang="zh">${han}</span><span><i>${reading}</i>${name}</span></button>`
  }).join('')
  $('.modes').setAttribute('aria-label',say('Compare brush studies','选择辅助方式'))
  $('.modes').innerHTML = Object.entries(modes).map(([key, labels]) =>
    `<button data-mode="${key}">${labels[lang]}</button>`).join('')
  $('.paths').innerHTML = `<svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
    <circle cx="3" cy="12" r="2.7" fill="currentColor"/><path d="M3 12Q8 -4 14 7T25 3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>${say('Stroke paths','笔画路径')}`
  $('.close').setAttribute('aria-label',say('Close','关闭'))
  $('#sources').innerHTML = `<h2 class="section">${say('Sources & method','出处与方法')}</h2>
    <div class="sources">${scripts.map(script => {
      const s = catalogue[script]
      return `<article><h3>${s.work[lang]}</h3><p>${s.credit[lang]}</p>
        ${s.links.map(([labels,url]) => `<a target="_blank" rel="noopener" href="${url}">${labels[lang]} ↗</a>`).join(' ')}
        </article>`
    }).join('')}</div>
    <p class="process">${say('The artwork details are cropped and scaled from scans. Red outlines locate each detail. The first study shows saved previews. The two new views use the desk’s Natural simulation and bristle renderer at full assistance. The guided paths are original teaching examples for these nine forms. They illustrate one way to write each shape. Actual brush movement cannot be recovered from a still image.',
      '作品局部取自扫描图，按原比例裁切缩放，红框标出选字。初版使用当时保存的预览。两种新版视图都采用墨韵的自然笔模拟与笔毫渲染，辅助开至最大。九个字形的示范路径为教学编写，是其中一种可能的写法，静态图像无法还原真实运笔。')}</p>
    <a class="top" href="#top">${say('Back to comparison','回到对照')} ↑</a>`
  compare()
  notes()
}

$('.choices').addEventListener('click', e => {
  const key = (e.target as Element).closest('button')?.dataset.character as Character
  if (key && key !== character) { character = key; compare(); notes() }
})
$('.modes').addEventListener('click', e => {
  const key = (e.target as Element).closest('button')?.dataset.mode as Mode
  if (key && key !== mode) { mode = key; compare(); notes() }
})
$('.paths').onclick = () => { paths = !paths; compare() }
modal.onclick = event => { if (event.target === modal) modal.close() }
modal.onclose = () => { modal.classList.remove('overview'); $('#details').replaceChildren() }
if (desk) {
  $('header').hidden = true
  character = characters.find(key => words[key][0] === desk.dataset.glyph) ?? 'mountain'
  lang = desk.lang === 'zh-CN' ? 1 : 0
  // Resolve anchors here. In srcdoc the default base URL is the parent desk.
  document.addEventListener('click', event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link) return
    event.preventDefault()
    document.getElementById(link.hash.slice(1))?.scrollIntoView()
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || modal.open) return
    event.preventDefault()
    desk.dispatchEvent(new Event('wiki-exit'))
  })
}
page()
