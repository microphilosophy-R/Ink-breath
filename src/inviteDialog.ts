import { inviteUrl, type PracticeInvite } from './invite.ts'
import { penName, t } from './language.ts'
import { el } from './ui.ts'

export const invitation = el<HTMLDialogElement>('invite-dialog')
const link = el<HTMLTextAreaElement>('invite-link')
const copy = el('invite-copy')
const share = el('invite-share')
const status = el('invite-status')

el('invite-close').onclick = () => invitation.close()
link.onclick = () => link.select()

function selectForCopy() {
  link.hidden = false
  link.focus()
  link.select()
  status.textContent = t('Copy the selected link to send it.', '请复制选中的链接，发给朋友。')
}

export function openInvitation(prompt: PracticeInvite) {
  const { glyph, brush } = prompt
  const name = penName(brush)
  const url = inviteUrl(prompt)
  const title = t(`Write ${glyph} with me`, `一起写「${glyph}」`)
  el('invite-title').textContent = title
  el('invite-brush').textContent = t(`${name} brush`, name + '笔')
  // Draw only the built-in guide. The sheet and seal layers stay private.
  const preview = el<HTMLCanvasElement>('invite-guide')
  const ctx = preview.getContext('2d')!
  ctx.clearRect(0, 0, preview.width, preview.height)
  ctx.drawImage(el<HTMLCanvasElement>('reference'), 0, 0, preview.width, preview.height)
  status.textContent = ''
  link.hidden = true
  link.value = url
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url)
      status.textContent = t('Link copied', '链接已复制')
    } catch {
      // Some file viewers and WebViews can only copy from a selection.
      selectForCopy()
    }
  }
  share.hidden = !navigator.share
  share.onclick = async () => {
    try {
      await navigator.share({ title: t('Ink & Breath', '墨韵'), text: title + ' · ' + name, url })
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) selectForCopy()
    }
  }
  invitation.showModal()
}
