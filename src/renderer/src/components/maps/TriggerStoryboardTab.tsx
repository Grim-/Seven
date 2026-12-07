import type { TriggerDef } from '@shared/game/triggers'
import { StoryboardBindingEditor } from '../worlds/StoryboardBindingEditor'

interface Props {
  trigger: TriggerDef
  world: string
  onChange: (next: TriggerDef) => void
  onFlush?: () => void
}

export function TriggerStoryboardTab({ trigger, world, onChange, onFlush }: Props) {
  return (
    <StoryboardBindingEditor
      worldId={world}
      title={trigger.name}
      context="trigger"
      value={{
        storyboardId: trigger.storyboardId,
        subInputs: trigger.subInputs,
        graph: trigger.graph
      }}
      onChange={(binding) =>
        onChange({
          ...trigger,
          storyboardId: binding.storyboardId,
          subInputs: binding.subInputs,
          graph: binding.graph
        })
      }
      onStarterPicked={(starter, binding) =>
        onChange({
          ...trigger,
          storyboardId: binding.storyboardId,
          subInputs: binding.subInputs,
          graph: binding.graph,
          fires: starter.fires
        })
      }
      onFlush={onFlush}
    />
  )
}
