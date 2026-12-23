import { lessons } from './lessons.ts'
import { brushKeys, type BrushKey } from './presets.ts'

export type PracticeInvite = { glyph: string, brush: BrushKey }

function practiceInvite(glyph: string | null, brush: string | null): PracticeInvite | undefined {
  const key = brushKeys.find(key => key === brush)
  if (key && glyph && lessons.some(lesson => lesson.glyph === glyph)) return { glyph, brush: key }
}

export function inviteUrl({ glyph, brush }: PracticeInvite): string {
  if (!practiceInvite(glyph, brush)) throw new RangeError('Unknown practice character or brush')
  // Share only the prompt, even when the sender is using a local file or the APK.
  const params = new URLSearchParams({ practice: glyph, brush })
  return `https://microphilosophy-r.github.io/Ink-breath/#${params}`
}

export function parseInvite(hash: string): PracticeInvite | undefined {
  // Require exactly two fields. URLSearchParams alone ignores empty segments and a leading '?'.
  if (!/^#[^?&]+&[^?&]+$/.test(hash)) return
  const params = new URLSearchParams(hash.slice(1))
  return practiceInvite(params.get('practice'), params.get('brush'))
}
