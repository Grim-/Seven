import { MessageSquare, UserPlus } from 'lucide-react'
import { Bond, Containment, Mind } from '@shared/game/components'
import { defaultDialogueTree } from '@shared/game/dialogue'
import { useDialogue } from '../dialogue/dialogueStore'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { registerVerbRunner } from './registry'

const talk = (persona: string, name: string): void => useDialogue.getState().startDialogue(defaultDialogueTree(persona, name), name)

registerVerbRunner('talk', Mind, {
  icon: MessageSquare,
  run: ({ object, mapId }, mind) =>
    useDialogue.getState().startDialogue({ ...defaultDialogueTree(mind.persona, object.name), thing: { map: mapId, id: object.id } }, object.name),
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

registerVerbRunner('uplift', Mind, {
  icon: UserPlus,
  run: ({ world, mapId, object }) =>
    engine('things.promoteToSheet', { world, target: { placed: { map: mapId, id: object.id } } })
      .then((sheet) => toast.success(`${object.name} is a character`, `It speaks through ${sheet.title} now.`))
      .catch(failed(`Could not make ${object.name} a character`))
})
