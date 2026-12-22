import type { Model } from './model.ts'
import type { BrushKey } from './presets.ts'

type Language = 'en' | 'zh-CN'
const preference = 'ink-and-breath.language'
let language: Language = 'en'

export function initialLanguage(saved: string | null, locale: string): Language {
  if (saved === 'en' || saved === 'zh-CN') return saved
  return /^zh(?:-|$)/i.test(locale) ? 'zh-CN' : 'en'
}

export function t(english: string, chinese: string) {
  return language === 'zh-CN' ? chinese : english
}

export function brushName(model: Model) {
  return t(model, model === 'Natural' ? '自然笔' : '仿真笔')
}

export function penName(key: BrushKey) {
  switch (key) {
    case 'natural': return t('Natural', '自然')
    case 'regular': return t('Regular', '楷书')
    case 'clerical': return t('Clerical', '隶书')
    case 'running': return t('Running', '行书')
    case 'physical': return t('Physical', '仿真')
  }
}

export function setupLanguage(button: HTMLButtonElement, refresh: () => void) {
  let saved = null
  try { saved = localStorage.getItem(preference) } catch { /* Storage may be disabled. */ }
  language = initialLanguage(saved, navigator.language)

  // Keep the original text and attributes so switching back to English never
  // replaces a nested control, its event listeners, or the current drawing.
  const labels: (() => void)[] = []
  for (const element of document.querySelectorAll<HTMLElement>('[data-zh], [data-zh-label], [data-zh-title]')) {
    const { zh, zhLabel, zhTitle } = element.dataset
    if (zh) {
      const text = [...element.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())!
      const english = text.textContent!
      labels.push(() => { text.textContent = t(english, zh) })
    }
    if (zhLabel) {
      const label = element.getAttribute('aria-label')!
      labels.push(() => element.setAttribute('aria-label', t(label, zhLabel)))
    }
    const title = element.title
    const translatedTitle = zhTitle ?? zhLabel
    if (title && translatedTitle) labels.push(() => { element.title = t(title, translatedTitle) })
  }

  function apply() {
    document.documentElement.lang = language
    button.textContent = t('中文', 'EN')
    button.lang = t('zh-CN', 'en')
    button.title = t('切换到简体中文', 'Switch to English')
    button.setAttribute('aria-label', button.title)
    labels.forEach(localize => localize())
    refresh()
  }

  button.onclick = () => {
    language = language === 'en' ? 'zh-CN' : 'en'
    try { localStorage.setItem(preference, language) } catch { /* Keep the choice for this session. */ }
    apply()
  }
  apply()
}
