import { conditionLeafMetas, defaultCondition } from '../../rules/conditions'
import { CREATURE_TEMPLATES, ITEM_TEMPLATES } from '../../templateKinds'
import { CONDITION_EXPORTS, SHEET_EXPORTS } from '../exports'
import type { ConditionNodeKind, StoryNodeCatalogEntry } from '../types'

const SHARED_CONDITION_NODES: readonly StoryNodeCatalogEntry[] = conditionLeafMetas().map((meta) => ({
  kind: `cond_${meta.kind}` as ConditionNodeKind,
  category: 'condition',
  menuGroup: 'Conditions',
  menuSubgroup: 'Character Rules',
  label: meta.label,
  badge: meta.kind.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase(),
  description: meta.description,
  tone: 'alert',
  exports: { condition: CONDITION_EXPORTS },
  defaultData: () => ({ condition: defaultCondition(meta.kind) })
}))

const STORYBOARD_CONDITION_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'branch',
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
    label: 'Flag / Var Check',
    badge: 'IF',
    description: 'Compare any flag or variable (=, !=, >, >=, <, <=, contains) → True / False.',
    tone: 'alert',
    defaultData: () => ({ flag: '', op: 'is_set', expected: '' })
  },
  {
    kind: 'compound_check',
    exports: { itemId: ITEM_TEMPLATES, statKey: 'stat' },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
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
    exports: { checkId: 'check', creatureId: CREATURE_TEMPLATES, creatureCheckId: 'check', actorRef: SHEET_EXPORTS },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'Checks & Flags',
    stage: true,
    label: 'Dice / Skill Check',
    badge: 'ROLL',
    description: 'Visual skill or d20 check against DC → Pass / Fail (optional Crit ports).',
    tone: 'alert',
    defaultData: () => ({ checkId: 'perception', dc: 12, critBranches: false })
  },
  {
    kind: 'has_component',
    exports: { itemId: ITEM_TEMPLATES, actorRef: SHEET_EXPORTS },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    label: 'Has ECS / Item',
    badge: 'ECS?',
    description: 'Pure ECS check: does the hero carry a specific Component type or Item ID?',
    tone: 'alert',
    defaultData: () => ({ requireComponent: '', itemId: '' })
  },
  {
    kind: 'stat_check',
    exports: { statKey: 'stat', actorRef: SHEET_EXPORTS },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    label: 'Stat / Resource Check',
    badge: 'STAT?',
    description: 'Check HP %, Gold, Level, XP, or a resource pool against a threshold.',
    tone: 'alert',
    defaultData: () => ({ statKey: 'hp_pct', op: 'gte', threshold: 50 })
  },
  {
    kind: 'location_check',
    exports: { mapId: 'map', actorRef: SHEET_EXPORTS },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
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
    label: 'Time / Weather Check',
    badge: 'TIME?',
    description: 'Check current day phase (dawn/day/dusk/night) or active weather.',
    tone: 'alert',
    defaultData: () => ({ dayPhase: 'night', weather: '' })
  },
  {
    kind: 'faction_check',
    exports: { factionId: 'faction' },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
    label: 'Faction Check',
    badge: 'FACTION?',
    description: 'Check a Faction power threshold or diplomatic stance.',
    tone: 'alert',
    defaultData: () => ({ factionId: '', minPower: 10, stance: '' })
  },
  {
    kind: 'actor_status_check',
    exports: { actorRef: SHEET_EXPORTS },
    category: 'condition',
    menuGroup: 'Conditions',
    menuSubgroup: 'World & Actor',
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
