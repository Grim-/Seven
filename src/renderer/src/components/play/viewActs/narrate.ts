import { useDialogue } from '../dialogue/dialogueStore'
import { registerViewAct } from './registry'

registerViewAct('narrate', (data, { title }) => {
  const text = String(data.text ?? '').trim()
  if (text) useDialogue.getState().addNarration('dm', title || 'Narrator', text)
})
