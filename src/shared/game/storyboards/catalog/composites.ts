import { STORYBOARD_EXPORTS } from '../exports'
import type { StoryNodeCatalogEntry } from '../types'
import { anyNodeExports } from './index'

export const COMPOSITE_NODES: readonly StoryNodeCatalogEntry[] = [
  {
    kind: 'sequence',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Branching & Routing',
    label: 'Sequence',
    badge: 'SEQ',
    description: 'Run child branches in order (Step 1 → Step 2 → …); stops on failure.',
    tone: 'cyan',
    defaultData: () => ({ branchCount: 3 })
  },
  {
    kind: 'selector',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Branching & Routing',
    label: 'Selector (Fallback)',
    badge: 'SEL',
    description: 'Try child branches in priority order until the first succeeds.',
    tone: 'cyan',
    defaultData: () => ({ branchCount: 3 })
  },
  {
    kind: 'switch_var',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Branching & Routing',
    label: 'Switch / Router',
    badge: 'SWITCH',
    description: 'Route to N named outputs by comparing a variable or flag.',
    tone: 'cyan',
    defaultData: () => ({
      flag: 'tone',
      cases: [
        { id: 'c1', label: 'Case A', op: 'eq', value: 'a' },
        { id: 'c2', label: 'Case B', op: 'eq', value: 'b' }
      ]
    })
  },
  {
    kind: 'random_branch',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Random & Parallel',
    label: 'Random Selector',
    badge: 'RAND',
    description: 'Pick one of N weighted branches at random.',
    tone: 'cyan',
    defaultData: () => ({
      options: [
        { id: 'o1', label: 'Path A', weight: 50 },
        { id: 'o2', label: 'Path B', weight: 50 }
      ]
    })
  },
  {
    kind: 'shuffle_bag',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Random & Parallel',
    label: 'Shuffle Bag',
    badge: 'BAG',
    description: 'Pick branches randomly without repeating until all are visited.',
    tone: 'cyan',
    defaultData: () => ({
      options: [
        { id: 'o1', label: 'Draw 1', weight: 1 },
        { id: 'o2', label: 'Draw 2', weight: 1 },
        { id: 'o3', label: 'Draw 3', weight: 1 }
      ]
    })
  },
  {
    kind: 'parallel',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Random & Parallel',
    label: 'Parallel',
    badge: 'PAR',
    description: 'Fire multiple non-blocking branches simultaneously, then continue.',
    tone: 'cyan',
    defaultData: () => ({ branchCount: 2 })
  },
  {
    kind: 'sub_storyboard',
    category: 'composite',
    menuGroup: 'Flow & Logic',
    menuSubgroup: 'Modular Graphs',
    label: 'Sub-Graph',
    badge: 'SUB',
    description: 'Chain into another Storyboard by ID to keep graphs modular.',
    tone: 'cyan',
    // Overrides patch child nodes of another board, so they may hold any node's fields.
    exports: { storyboardId: STORYBOARD_EXPORTS, nodeOverrides: { values: { fields: anyNodeExports } } },
    defaultData: () => ({ storyboardId: '' })
  },
]
