import { conditionLeafMetas, defaultCondition } from '../../rules/conditions'
import type { ConditionNodeKind, StoryNodeCatalogEntry } from '../types'
import { ALL_CTX, WORLD_META_CTX } from './contexts'

const SHARED_CONDITION_NODES: readonly StoryNodeCatalogEntry[] = conditionLeafMetas().map((meta) => ({
  kind: `cond_${meta.kind}` as ConditionNodeKind,
  category: 'condition',
  menuGroup: 'Conditions',
  menuSubgroup: 'Character Rules',
  contexts: ALL_CTX,
  label: meta.label,
  badge: meta.kind.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase(),
  description: meta.description,
  tone: 'alert',
  defaultData: () => ({ condition: defaultCondition(meta.kind) })
}))

const STORYBOARD_CONDITION_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'branch',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
    contexts: ALL_CTX,
    label: 'Flag / Var Check',
    badge: 'IF',
    description: 'Compare any flag or variable (=, !=, >, >=, <, <=, contains) → True / False.',
    tone: 'alert',
    defaultData: () => ({ flag: '', op: 'is_set', expected: '' })
  },
  {
    kind: 'compound_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
    contexts: ALL_CTX,
    label: 'Compound (AND/OR)',
    badge: 'LOGIC',
    description: 'Evaluate multiple flag/variable rules combined with AND, OR, or NOT.',
    tone: 'alert',
    defaultData: () => ({
      logicOp: 'and',
      rules: [{ flag: '', op: 'is_set', expected: '' }]
    })
  },
  {
    kind: 'skill_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
    stage: true,
    contexts: ALL_CTX,
    label: 'Dice / Skill Check',
    badge: 'ROLL',
    description: 'Visual skill or d20 check against DC → Pass / Fail (optional Crit ports).',
    tone: 'alert',
    defaultData: () => ({ checkId: 'perception', dc: 12, critBranches: false })
  },
  {
    kind: 'has_component',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Has ECS / Item',
    badge: 'ECS?',
    description: 'Pure ECS check: does the hero carry a specific Component type or Item ID?',
    tone: 'alert',
    defaultData: () => ({ requireComponent: '', itemId: '' })
  },
  {
    kind: 'stat_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Stat / Resource Check',
    badge: 'STAT?',
    description: 'Check HP %, Gold, Level, XP, or a resource pool against a threshold.',
    tone: 'alert',
    defaultData: () => ({ statKey: 'hp_pct', op: 'gte', threshold: 50 })
  },
  {
    kind: 'location_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Location Check',
    badge: 'HERE?',
    description: 'Check if the party is in a specific Place, Voronoi Region, or Map.',
    tone: 'alert',
    defaultData: () => ({ placeKey: '', regionKey: '', mapId: '' })
  },
  {
    kind: 'time_weather_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Time / Weather Check',
    badge: 'TIME?',
    description: 'Check current day phase (dawn/day/dusk/night) or active weather.',
    tone: 'alert',
    defaultData: () => ({ dayPhase: 'night', weather: '' })
  },
  {
    kind: 'faction_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Faction Check',
    badge: 'FACTION?',
    description: 'Check a Faction power threshold or diplomatic stance.',
    tone: 'alert',
    defaultData: () => ({ factionId: '', minPower: 10, stance: '' })
  },
  {
    kind: 'actor_status_check',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    contexts: WORLD_META_CTX,
    label: 'Actor Status Check',
    badge: 'NPC?',
    description: 'Check if a World NPC is alive, dead, in party, or present here.',
    tone: 'alert',
    defaultData: () => ({ actorRef: '', actorStatus: 'alive' })
  },
]

export const CONDITION_NODES: readonly StoryNodeCatalogEntry[] = [
  ...SHARED_CONDITION_NODES,
  ...STORYBOARD_CONDITION_NODES
]
