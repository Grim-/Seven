import type { StoryNodeCatalogEntry } from '../types'
import { ALL_CTX, WORLD_META_CTX } from './contexts'

export const DECORATOR_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'gate',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Guards & Limits',
    contexts: ALL_CTX,
    label: 'Gate / Guard',
    badge: 'GATE',
    description: 'Allow flow through only if a flag, variable, or ECS component matches.',
    tone: 'default',
    defaultData: () => ({ flag: '', op: 'is_set', expected: '' })
  },
  {
    kind: 'inverter',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Result Modifiers',
    contexts: ALL_CTX,
    label: 'Inverter',
    badge: 'NOT',
    description: 'Flip the child branch Pass ↔ Fail result inside Sequences/Selectors.',
    tone: 'default',
    defaultData: () => ({})
  },
  {
    kind: 'once',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Guards & Limits',
    contexts: ALL_CTX,
    label: 'Once (One-Shot)',
    badge: 'ONCE',
    description: 'Run the child branch only once; subsequent visits take Already Ran.',
    tone: 'default',
    defaultData: () => ({ onceKey: '' })
  },
  {
    kind: 'repeater',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Guards & Limits',
    contexts: ALL_CTX,
    label: 'Repeater / Loop',
    badge: 'LOOP',
    description: 'Repeat a branch N times or while a flag remains set, then exit Done.',
    tone: 'default',
    defaultData: () => ({ repeatCount: 2, whileFlag: '' })
  },
  {
    kind: 'chance',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Guards & Limits',
    contexts: ALL_CTX,
    label: 'Chance %',
    badge: '%',
    description: 'Run Hit with X% probability, otherwise route to Miss.',
    tone: 'default',
    defaultData: () => ({ percent: 50 })
  },
  {
    kind: 'delay',
    category: 'decorator',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Stage & Audio',
    stage: true,
    contexts: ALL_CTX,
    label: 'Delay / Hold',
    badge: 'WAIT',
    description: 'Pause for N ms (or display a subtle hold caption) before continuing.',
    tone: 'default',
    defaultData: () => ({ durationMs: 900, caption: '' })
  },
  {
    kind: 'force_result',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Result Modifiers',
    contexts: ALL_CTX,
    label: 'Force Result',
    badge: 'FORCE',
    description: 'Override child outcome upward as Pass or Fail inside composite trees.',
    tone: 'default',
    defaultData: () => ({ forceStatus: 'pass' })
  },
  {
    kind: 'mood_scope',
    category: 'decorator',
    menuGroup: 'Story & Stage',
    menuSubgroup: 'Stage & Audio',
    contexts: ALL_CTX,
    label: 'Mood / Audio Scope',
    badge: 'SCOPE',
    description: 'Apply MoodGlow and/or ambient track for the child branch.',
    tone: 'default',
    defaultData: () => ({ moodPreset: 'hearth', moodStrength: 0.35, ambientTrack: '' })
  },
  {
    kind: 'cooldown',
    category: 'decorator',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Guards & Limits',
    contexts: WORLD_META_CTX,
    label: 'Cooldown',
    badge: 'CD',
    description: 'Prevent re-running until N in-world minutes have elapsed.',
    tone: 'default',
    defaultData: () => ({ cooldownKey: '', cooldownMinutes: 60 })
  },
]
