import type { StoryboardPresentation, StoryboardStarterKind } from '@shared/game/storyboards'

export interface StarterMeta {
  kind: StoryboardStarterKind
  label: string
  hint: string
  presentation: StoryboardPresentation
}

/** Every starting layout a new storyboard can begin from, in one list. */
export const STARTER_LIST: readonly StarterMeta[] = [
  { kind: 'prelude', label: 'Scene / Prelude', hint: 'Curtain, visual scene, and handoff into Chat or Play', presentation: 'stage' },
  {
    kind: 'agent_char_forge',
    label: 'Agent Character Forge',
    hint: 'Spool model → agent writes a sheet → show the live sheet → Chat or Play',
    presentation: 'stage'
  },
  { kind: 'decision', label: 'Branching Choice', hint: 'Illustrated choice scroll with branches and outcomes', presentation: 'inline' },
  { kind: 'action', label: 'Action / Skill Check', hint: 'Quick roll against a DC with Pass/Fail branches', presentation: 'inline' },
  { kind: 'trap', label: 'Trap / Hazard', hint: 'Save roll, damage, buff, and visual feedback', presentation: 'inline' },
  { kind: 'portal', label: 'Portal / Travel', hint: 'Move the party to another map, place, or world', presentation: 'inline' },
  { kind: 'shop', label: 'Merchant Shop', hint: 'Open a merchant storefront stocked from the catalog', presentation: 'stage' },
  { kind: 'outcome', label: 'Event Fallout', hint: 'World mutations, faction shifts, and almanac updates', presentation: 'inline' },
  { kind: 'blank', label: 'Blank Canvas', hint: 'Start with a single Visual Novel scene beat', presentation: 'stage' }
]

export const PRESENTATION_LABEL: Record<StoryboardPresentation, string> = {
  stage: 'Full Stage',
  inline: 'Inline Card'
}
