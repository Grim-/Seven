import { MessageSquare } from 'lucide-react'
import { Mind } from '@shared/game/components'
import { defaultDialogueTree } from '@shared/game/dialogue'
import { useDialogue } from '../dialogue/dialogueStore'
import { registerVerbRunner } from './registry'

const talk = (mind: Mind, name: string): void => useDialogue.getState().startDialogue(defaultDialogueTree(mind.persona, name), name)

registerVerbRunner('talk', Mind, {
  icon: MessageSquare,
  run: ({ object }, mind) => talk(mind, object.name),
  runHeld: ({ name }, mind) => talk(mind, name)
})
