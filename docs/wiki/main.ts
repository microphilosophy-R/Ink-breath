/// <reference types="vite/client" />
import { paint } from '../../src/ink.ts'
import { scripts, characters, study, type Character, type Script } from '../../src/studies.ts'
import { catalogue } from './catalogue.ts'

const assets = import.meta.glob<string>('../style-assets/*/*.jpg', { eager: true, query: '?inline', import: 'default' })
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const words = {
  mountain: ['山', 'shān', 'Mountain'], person: ['人', 'rén', 'Person'], water: ['水', 'shuǐ', 'Water']
}
let character: Character = 'mountain'
const paths = new Set<Script>()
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
async function specimen(c: HTMLCanvasElement, script: Script, context = false) {
  const { file, box: [x,y,w,h] } = catalogue[script].specimens[character]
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
    ctx.lineWidth = 10
    ctx.stroke()
    ctx.strokeStyle = '#ce4028'
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(line[0].x,line[0].y,11,0,2*Math.PI)
    ctx.fillStyle = '#ce4028'
    ctx.fill()
  }
  ctx.restore()
}

// Reuse the clean ink layer in both views so a hidden path leaves no trace.
const cache = new Map<string, { sheet: HTMLCanvasElement, marks: ReturnType<typeof study> }>()
function renderInk(parent: Element, script: Script) {
  const id = character + script
  let entry = cache.get(id)
  if (!entry) {
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = 640
    const marks = study(character,script,true)
    marks.forEach((line,i) => paint(sheet.getContext('2d')!,line,i+3))
    entry = { sheet, marks }
    cache.set(id,entry)
  }
  const ctx = parent.querySelector<HTMLCanvasElement>('.ink canvas')!.getContext('2d')!
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  ctx.drawImage(entry.sheet,0,0)
  const visible = paths.has(script)
  if (visible) pathOverlay(ctx,entry.marks)
  const toggle = parent.querySelector<HTMLButtonElement>('.paths')!
  const label = visible ? say('Hide path','隐藏笔路') : say('Show path','显示笔路')
  toggle.setAttribute('aria-pressed', String(visible))
  toggle.setAttribute('aria-label', label + ' · ' + say(catalogue[script].name, catalogue[script].han) + ' ' + words[character][0])
  toggle.querySelector('span')!.textContent = label
}

function pair(script: Script, zoomed = false) {
  const s = catalogue[script]
  const name = say(s.name, s.han) + ' ' + words[character][0]
  const source = script === 'running' ? say('Ink on paper','墨迹') : say('Rubbing','拓本')
  const example = say('Brush study', '临写示范')
  return `<div class="pair" data-script="${script}">
    ${zoomed ? '' : `<button class="enlarge" aria-haspopup="dialog" aria-label="${say('Enlarge','放大')} ${name}"></button>`}
    <div class="art">${canvas(name + ' ' + source)}<small>${source}</small></div>
    <div class="ink">
      <div class="study">
        ${canvas(name + ' ' + example)}
        <button class="paths">
          <svg width="19" height="14" viewBox="0 0 22 16" aria-hidden="true">
            <circle cx="3" cy="12" r="2.4" fill="currentColor"/>
            <path d="M3 12Q8 -3 12 7T21 3" fill="none" stroke="currentColor" stroke-width="1.7"/>
          </svg><span></span>
        </button>
      </div>
      <small>${example}</small>
    </div>
  </div>`
}

function drawPair(parent: Element, script: Script) {
  void specimen(parent.querySelector('.art canvas')!, script)
  renderInk(parent,script)
  parent.querySelector<HTMLButtonElement>('.paths')!.onclick = () => {
    if (paths.has(script)) paths.delete(script)
    else paths.add(script)
    // Keep the enlarged study and its plate in sync without moving focus.
    for (const view of document.querySelectorAll(`.pair[data-script="${script}"]`)) renderInk(view,script)
  }
}

function enlarge(script: Script) {
  selectPractice(script)
  const entry = catalogue[script].specimens[character]
  $('#details').innerHTML = `<h2 id="zoomtitle">${heading(script)}</h2>
    <p class="muted">${caption(script)}</p>
    ${pair(script,true)}
    <h3>${entry.feature[lang]}</h3><p>${entry.look[lang]}</p>
    <p>${entry.gap[lang]}</p>`
  drawPair($('#details'),script)
  modal.showModal()
  modal.scrollTop = 0
}

function compare() {
  selectPractice(selected)
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-character]')) {
    el.setAttribute('aria-pressed', String(el.dataset.character === character))
  }
  const plates = $('.plates')
  plates.innerHTML = scripts.map((script,i) => {
    const s = catalogue[script], entry = s.specimens[character]
    return `<article>
      <h2><sup>0${i+1}</sup>${heading(script)}</h2>
      ${pair(script)}
      <div class="finding">
        <h3>${entry.feature[lang]}</h3><p>${entry.look[lang]}</p>
        <div class="actions">
          <a href="#${script}">${say('Study','读帖')} · ${s.work[lang]} ↓</a>
          ${desk ? `<button data-practice="${script}">${say('Practice ' + s.name, '临写' + s.han)} →</button>` : ''}
        </div>
      </div></article>`
  }).join('')
  scripts.forEach((script,i) => {
    const plate = plates.children[i]
    plate.querySelector<HTMLButtonElement>('.enlarge')!.onclick = () => enlarge(script)
    if (desk) $<HTMLButtonElement>(`[data-practice="${script}"]`).onclick = () => {
      selectPractice(script)
      desk.dispatchEvent(new Event('wiki-practice'))
    }
    drawPair(plate,script)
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
        <div class="review"><h4>${say('Comparing the forms','字形对照')}</h4><p>${entry.gap[lang]}</p>
          <h4>${say('Try it','动笔试试')} · ${words[character][0]} ${words[character][1]}</h4><p>${entry.practice[lang]}</p></div>
      </article>`
    }).join('')
  scripts.forEach(script => { void specimen($('#' + script + ' canvas'), script, true) })
}

function page() {
  document.documentElement.lang = lang ? 'zh-Hans' : 'en'
  document.title = say('Three scripts · Ink & Breath', '书法图鉴 · 墨韵')
  const language = $<HTMLButtonElement>('.language')
  language.textContent = say('中文', 'English')
  language.lang = say('zh-Hans', 'en')
  language.onclick = () => { lang = lang ? 0 : 1; page() }
  $('h1').textContent = say('One character, three scripts', '一字三体')
  $('.method').textContent = say('Select a pair to enlarge it. Choose “Show path” to follow the brush. Red dots mark where each stroke begins.',
    '点选任一组可放大对照。点示范图上的「显示笔路」查看运笔走向，红点标出每一笔的起点。')
  $('.choices').setAttribute('aria-label',say('Character','选字'))
  $('.choices').innerHTML = characters.map(key => {
    const [han, reading, name] = words[key]
    return `<button data-character="${key}"><span lang="zh">${han}</span><span><i>${reading}</i>${name}</span></button>`
  }).join('')
  $('.close').setAttribute('aria-label',say('Close','关闭'))
  $('#sources').innerHTML = `<h2 class="section">${say('Sources & method','出处与方法')}</h2>
    <div class="sources">${scripts.map(script => {
      const s = catalogue[script]
      return `<article><h3>${s.work[lang]}</h3><p>${s.credit[lang]}</p>
        ${s.links.map(([labels,url]) => `<a target="_blank" rel="noopener" href="${url}">${labels[lang]} ↗</a>`).join(' ')}
        </article>`
    }).join('')}</div>
    <p class="process">${say('The details retain the proportions of the original scans. Red frames locate the characters in context. The brush studies use teaching paths drawn for these nine forms. Each path illustrates one possible way to write the character. A still image cannot establish the original movement of the brush.',
      '作品局部按扫描图原比例裁切缩放，红框标出选字在原作中的位置。九幅临写示范的笔路为教学编写，各呈现一种可能的写法。仅凭静态图像，无法确定原作的运笔过程。')}</p>
    <a class="top" href="#top">${say('Back to comparison','回到对照')} ↑</a>`
  compare()
  notes()
}

$('.choices').addEventListener('click', e => {
  const key = (e.target as Element).closest('button')?.dataset.character as Character
  if (key && key !== character) { character = key; paths.clear(); compare(); notes() }
})
modal.onclick = event => { if (event.target === modal) modal.close() }
modal.onclose = () => $('#details').replaceChildren()
if (desk) {
  $('header').hidden = true
  $('#title').append($('.language'))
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
