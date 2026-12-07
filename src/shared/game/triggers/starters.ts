import {
  starterBlankStoryboard,
  starterDecisionStoryboard,
  starterPortalStoryboard,
  starterShopStoryboard,
  starterTrapStoryboard,
  type Storyboard
} from '../storyboards'
import type { TriggerFires } from './trigger'

export type TriggerStarterId = 'portal' | 'trap' | 'shop' | 'check' | 'choice' | 'note' | 'blank'

export interface TriggerStarter {
  id: TriggerStarterId
  label: string
  description: string
  fires: TriggerFires
  build: (worldId: string, title: string) => Storyboard
}

function starterSkillCheckTrigger(worldId: string, title: string): Storyboard {
  return {
    id: `trig_check_${Date.now().toString(36)}`,
    worldId,
    title,
    description: 'Roll a skill check against a DC or creature, then branch on pass or fail.',
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'chk_1',
    nodes: [
      {
        id: 'chk_1',
        kind: 'skill_check',
        title,
        x: 120,
        y: 140,
        data: {
          text: 'Make a check to see what happens.',
          checkId: 'perception',
          dc: 12,
          againstMode: 'dc',
          passNote: 'You succeed.',
          failNote: 'You fail to make headway.'
        }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

function starterNoteTrigger(worldId: string, title: string): Storyboard {
  return {
    id: `trig_note_${Date.now().toString(36)}`,
    worldId,
    title,
    description: 'Shows an inline sign, inscription, or observation.',
    presentation: 'inline',
    trigger: { on: 'manual', once: false },
    entryNodeId: 'note_1',
    nodes: [
      {
        id: 'note_1',
        kind: 'scene_line',
        title,
        x: 120,
        y: 140,
        data: { text: '', lines: [{ id: 'l_1', text: '' }] }
      }
    ],
    edges: [],
    updatedAt: Date.now()
  }
}

export const TRIGGER_STARTERS: readonly TriggerStarter[] = [
  {
    id: 'portal',
    label: 'Portal / Doorway',
    description: 'Step into a doorway, stair, or border to travel to another map, place, or world.',
    fires: 'enter',
    build: (worldId, title) => starterPortalStoryboard(worldId, `trig_portal_${Date.now().toString(36)}`, title)
  },
  {
    id: 'trap',
    label: 'Trap / Hazard',
    description: 'Springs a hazard that deals damage (chain a skill check or flag gate ahead of it).',
    fires: 'enter',
    build: (worldId, title) => starterTrapStoryboard(worldId, `trig_trap_${Date.now().toString(36)}`, title)
  },
  {
    id: 'shop',
    label: 'Merchant Shop',
    description: 'Opens a shop stocked from catalog items or a loot table.',
    fires: 'interact',
    build: (worldId, title) => starterShopStoryboard(worldId, `trig_shop_${Date.now().toString(36)}`, title)
  },
  {
    id: 'check',
    label: 'Skill Check',
    description: 'Roll against a fixed DC or opposed creature, with branching pass/fail outcomes.',
    fires: 'interact',
    build: starterSkillCheckTrigger
  },
  {
    id: 'choice',
    label: 'Branching Choice',
    description: 'Interactive choices with optional skill checks, % odds, and outcome notes.',
    fires: 'interact',
    build: (worldId, title) => {
      const board = starterDecisionStoryboard(`trig_choice_${Date.now().toString(36)}`, title)
      return { ...board, worldId, presentation: 'inline' }
    }
  },
  {
    id: 'note',
    label: 'Narration / Sign',
    description: 'Displays a sign, inscription, or short discovery beat.',
    fires: 'interact',
    build: starterNoteTrigger
  },
  {
    id: 'blank',
    label: 'Blank Storyboard',
    description: 'Start from an empty inline Storyboard and wire any nodes you want.',
    fires: 'interact',
    build: (worldId, title) => starterBlankStoryboard(worldId, `trig_blank_${Date.now().toString(36)}`, title)
  }
]

const STARTER_BY_ID: Record<TriggerStarterId, TriggerStarter> = Object.fromEntries(
  TRIGGER_STARTERS.map((s) => [s.id, s])
) as Record<TriggerStarterId, TriggerStarter>

export function triggerStarter(id: TriggerStarterId): TriggerStarter {
  return STARTER_BY_ID[id]
}
