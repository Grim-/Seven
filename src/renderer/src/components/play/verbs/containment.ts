import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { DoorOpen, Sparkles } from 'lucide-react'
import { Containment } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { inPlay } from './inPlay'
import { registerVerbRunner } from './registry'

export const sealInto = (vessel: string, target: string): Promise<void> => inPlay('Seal', (world) => engine('containment.seal', { world, vessel, target }))

registerVerbRunner('release', Containment, {
  icon: DoorOpen,
  runHeld: ({ body }, _vessel, verb) => inPlay('Release', (world) => engine('containment.release', { world, vessel: body, being: verb.subject ?? '' }))
})

registerVerbRunner('enterInterior', Containment, {
  icon: DoorOpen,
  runHeld: ({ body, name }) => inPlay(name, world => engine('containment.enter', { world, vessel: body }))
})

registerVerbRunner('invokeBinding', Containment, {
  icon: Sparkles,
  runHeld: ({ body, name }, container, verb) => inPlay(name, async world => {
    const being = verb.subject ?? ''
    const storyboardId = await engine('containment.invoke', { world, vessel: body, being })
    await runPlayStoryboard({ world, title: container.nameOf(being), binding: { storyboardId, subInputs: { being, vessel: body } } })
  })
})
