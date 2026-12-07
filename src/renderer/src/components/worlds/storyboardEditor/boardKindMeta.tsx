import type { ReactNode } from 'react'
import { Clapperboard, Compass, GitBranch, Zap } from 'lucide-react'
import type { Storyboard, StoryboardKind, StoryboardPresentation, StoryboardStarterKind } from '@shared/game/storyboards'

export interface BoardKindMeta {
  kind: StoryboardKind
  label: string
  shortLabel: string
  badge: string
  toneClass: string
  borderClass: string
  bgClass: string
  icon: ReactNode
  summary: string
  typicalUses: readonly string[]
  defaultStarter: StoryboardStarterKind
  defaultPresentation: StoryboardPresentation
  starters: readonly {
    kind: StoryboardStarterKind
    label: string
    hint: string
    presentation?: StoryboardPresentation
  }[]
}

export const BOARD_KIND_LIST: readonly BoardKindMeta[] = [
  {
    kind: 'story',
    label: 'Story & Visual Scene',
    shortLabel: 'Story',
    badge: 'STORY',
    toneClass: 'text-accent',
    borderClass: 'border-accent/60',
    bgClass: 'bg-accent/12',
    icon: <Clapperboard className="h-4 w-4" />,
    summary: 'Cinematic scenes, preludes, visual novel dialogues, character setup, and illustrated story moments.',
    typicalUses: [
      'Campaign openings, preludes, and character selection or creation',
      'Visual novel cutscenes with standees, camera moves, VFX, and audio',
      'Mid-chat illustrated scenes run by an agent via run_storyboard'
    ],
    defaultStarter: 'prelude',
    defaultPresentation: 'stage',
    starters: [
      { kind: 'prelude', label: 'Scene / Prelude', hint: 'Curtain, visual scene, and handoff into Chat or Play', presentation: 'stage' },
      { kind: 'agent_char_forge', label: 'Agent Character Forge', hint: 'Spool model → Agent writes sheet → Show live sheet → Chat or Play', presentation: 'stage' },
      { kind: 'blank', label: 'Blank Canvas', hint: 'Start with a single Visual Novel Scene beat', presentation: 'stage' }
    ]
  },
  {
    kind: 'decision',
    label: 'Decision & Branching Choice',
    shortLabel: 'Decision',
    badge: 'DECISION',
    toneClass: 'text-tint-cyan',
    borderClass: 'border-tint-cyan/60',
    bgClass: 'bg-tint-cyan/12',
    icon: <GitBranch className="h-4 w-4" />,
    summary: 'Interactive player choices, skill checks, saving throws, dice rolls, and branching outcomes.',
    typicalUses: [
      'Illustrated choice scrolls with gated options and pass/fail checks',
      'In-chat or Play View dilemmas that branch into dialogue, combat, or rewards',
      'Reusable decision sub-graphs invoked by agents or world triggers'
    ],
    defaultStarter: 'decision',
    defaultPresentation: 'inline',
    starters: [
      { kind: 'decision', label: 'Branching Choice', hint: 'Illustrated choice scroll with branches and outcomes', presentation: 'inline' },
      { kind: 'action', label: 'Action / Skill Check', hint: 'Quick roll against a DC with Pass/Fail branches', presentation: 'inline' },
      { kind: 'blank', label: 'Blank Decision', hint: 'Empty canvas with full World & Character nodes unlocked', presentation: 'inline' }
    ]
  },
  {
    kind: 'world_reaction',
    label: 'World Reaction & Fallout',
    shortLabel: 'World',
    badge: 'WORLD',
    toneClass: 'text-ok',
    borderClass: 'border-ok/60',
    bgClass: 'bg-ok/12',
    icon: <Compass className="h-4 w-4" />,
    summary: 'State-driven reactions and mutations against the active running world or a specific world.',
    typicalUses: [
      'Updating places, regions, faction relations, clocks, and almanac entries',
      'World Event fallout boards and faction decree consequences',
      'Conditional branches reacting to world flags, weather, or party stats'
    ],
    defaultStarter: 'outcome',
    defaultPresentation: 'background',
    starters: [
      { kind: 'outcome', label: 'Event Fallout', hint: 'World mutations, faction shifts, and almanac updates', presentation: 'background' },
      { kind: 'decision', label: 'Interactive Fallout', hint: 'Player choice that mutates the target world', presentation: 'stage' },
      { kind: 'blank', label: 'Blank World Reaction', hint: 'Clean graph with World, Trigger & Character categories ready', presentation: 'background' }
    ]
  },
  {
    kind: 'trigger_action',
    label: 'Trigger & Map Action',
    shortLabel: 'Trigger',
    badge: 'TRIGGER',
    toneClass: 'text-alert',
    borderClass: 'border-alert/60',
    bgClass: 'bg-alert/12',
    icon: <Zap className="h-4 w-4" />,
    summary: 'Interactive traps, portals, shops, doors, spawners, and automated behaviors bound to maps or objects.',
    typicalUses: [
      'Map zone triggers, locked doors, chests, traps, and secret layers',
      'Portals & travel transitions between maps, places, or worlds',
      'Merchant storefronts, combat ambushes, damage/heal/buff/loot effects'
    ],
    defaultStarter: 'trap',
    defaultPresentation: 'background',
    starters: [
      { kind: 'trap', label: 'Trap / Hazard', hint: 'Save roll, damage, buff, and visual feedback', presentation: 'background' },
      { kind: 'portal', label: 'Portal / Travel', hint: 'Move the party to another map, place, or world', presentation: 'background' },
      { kind: 'shop', label: 'Merchant Shop', hint: 'Open a merchant storefront stocked from the catalog', presentation: 'stage' },
      { kind: 'blank', label: 'Blank Trigger', hint: 'Empty graph targeting map props, zones, or NPCs', presentation: 'background' }
    ]
  }
]

export const BOARD_KIND_BY_ID: Record<StoryboardKind, BoardKindMeta> = {
  story: BOARD_KIND_LIST[0],
  decision: BOARD_KIND_LIST[1],
  world_reaction: BOARD_KIND_LIST[2],
  trigger_action: BOARD_KIND_LIST[3]
}

export function resolveBoardKind(board: Pick<Storyboard, 'boardKind' | 'presentation'>): StoryboardKind {
  if (board.boardKind && BOARD_KIND_BY_ID[board.boardKind]) return board.boardKind
  if (board.presentation === 'background') return 'trigger_action'
  if (board.presentation === 'inline') return 'decision'
  return 'story'
}

export const PRESENTATION_LABEL: Record<StoryboardPresentation, string> = {
  stage: 'Full Stage',
  inline: 'Inline Card',
  background: 'Background'
}
