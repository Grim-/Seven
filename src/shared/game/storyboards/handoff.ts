import type { StoryboardHandoffSendMode, StoryboardHandoffTarget } from './types'

export interface StoryboardHandoffTargetMeta {
  value: StoryboardHandoffTarget
  label: string
  description: string
  /** Needs a world to jump into. */
  needsWorld?: boolean
}

export const STORYBOARD_HANDOFF_TARGETS: readonly StoryboardHandoffTargetMeta[] = [
  { value: 'current', label: 'Current Chat', description: 'Hand back to whoever ran this storyboard.' },
  { value: 'chat_default', label: 'Default Chat', description: 'Switch the chat to its plain reading layout.' },
  { value: 'chat_tabletop', label: 'Tabletop Chat', description: 'Switch the chat to the tabletop layout.' },
  { value: 'chat_cinema', label: 'Cinema Chat', description: 'Switch the chat to the cinema layout.' },
  { value: 'play_view', label: 'Play View', description: 'Jump into a live Play session in a world.', needsWorld: true }
]

export const STORYBOARD_SEND_MODES: readonly { value: StoryboardHandoffSendMode; label: string }[] = [
  { value: 'send', label: 'Send the directive' },
  { value: 'draft', label: 'Leave it as a draft' },
  { value: 'open_only', label: 'Just open, send nothing' }
]

export function handoffTarget(target?: StoryboardHandoffTarget | null): StoryboardHandoffTargetMeta {
  return STORYBOARD_HANDOFF_TARGETS.find((t) => t.value === target) ?? STORYBOARD_HANDOFF_TARGETS[0]
}
