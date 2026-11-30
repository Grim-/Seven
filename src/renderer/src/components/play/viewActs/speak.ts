import { cleanDialogueChoices } from '@shared/game/dialogue'
import { useDialogue } from '../dialogue/dialogueStore'
import { registerViewAct } from './registry'

registerViewAct('speak', (data, { title }) => {
  const dialogue = String(data.dialogue ?? '').trim()
  if (!dialogue) return
  const sheet = String(data.sheet ?? '').trim()
  const name = String(data.name ?? title ?? sheet).trim() || 'Character'
  useDialogue.getState().say(sheet, name, dialogue)
})

registerViewAct('offer_choices', (data) => {
  const choices = cleanDialogueChoices(data.choices)
  useDialogue.getState().setDynamicChoices(choices)
})
