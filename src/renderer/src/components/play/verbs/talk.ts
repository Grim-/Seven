import { MessageSquare } from 'lucide-react'
import { Bond, Containment, Mind } from '@shared/game/components'
import { defaultDialogueTree } from '@shared/game/dialogue'
import { useDialogue } from '../dialogue/dialogueStore'
import { registerVerbRunner } from './registry'

const talk = (persona: string, name: string): void => useDialogue.getState().startDialogue(defaultDialogueTree(persona, name), name)

registerVerbRunner('talk', Mind, {
  icon: MessageSquare,
  run: ({ object }, mind) => talk(mind.persona, object.name),
  runHeld: ({ name }, mind) => talk(mind.persona, name)
})

registerVerbRunner('talk', Containment, {
  icon: MessageSquare,
  run: (_ctx, vessel, verb) => talk(vessel.persona(verb.subject ?? ''), vessel.nameOf(verb.subject ?? '')),
  runHeld: (_ctx, vessel, verb) => talk(vessel.persona(verb.subject ?? ''), vessel.nameOf(verb.subject ?? ''))
})

registerVerbRunner('talk', Bond, {
  icon: MessageSquare,
  run: (_ctx, bond) => talk(bond.persona, bond.title),
  runHeld: (_ctx, bond) => talk(bond.persona, bond.title)
})
