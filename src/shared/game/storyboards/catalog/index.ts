import { graphNodeRegistry, type GraphNodeDef } from '../../../extensions/nodes/registry'
import type { ExportFields } from '../exports'
import type { Storyboard, StoryNodeCatalogEntry, StoryNodeCategory, StoryNodeKind } from '../types'
import { COMPOSITE_NODES } from './composites'
import { CONDITION_NODES } from './conditions'
import { DECORATOR_NODES } from './decorators'
import { STORY_LEAF_NODES } from './story'
import { TRIGGER_LEAF_NODES } from './triggers'
import { WORLD_LEAF_NODES } from './world'
import './multiplierNodes'
import './mapNodes'

export const STORY_NODE_CATALOG: readonly StoryNodeCatalogEntry[] = [
  ...COMPOSITE_NODES,
  ...DECORATOR_NODES,
  ...CONDITION_NODES,
  ...STORY_LEAF_NODES,
  ...WORLD_LEAF_NODES,
  ...TRIGGER_LEAF_NODES
]

export const STORY_NODE_BY_KIND: Record<StoryNodeKind, StoryNodeCatalogEntry> = Object.fromEntries(
  STORY_NODE_CATALOG.map((entry) => [entry.kind, entry])
) as Record<StoryNodeKind, StoryNodeCatalogEntry>

for (const entry of STORY_NODE_CATALOG) {
  graphNodeRegistry.register(
    {
      id: entry.kind,
      graphScope: 'storyboard',
      label: entry.label,
      group: entry.menuGroup,
      subgroup: entry.menuSubgroup,
      description: entry.description,
      tone: entry.tone,
      stage: entry.stage,
      outputs: [{ id: 'next', label: 'Next', tone: 'default' }],
      defaultData: entry.defaultData() as Record<string, unknown>,
      exports: entry.exports
    },
    'builtin'
  )
}

function toCatalogEntry(def: GraphNodeDef): StoryNodeCatalogEntry {
  const validCats = new Set<StoryNodeCategory>(['composite', 'decorator', 'condition', 'leaf'])
  const category: StoryNodeCategory = validCats.has(def.group as StoryNodeCategory)
    ? (def.group as StoryNodeCategory)
    : 'leaf'
  return {
    kind: def.id as StoryNodeKind,
    category,
    menuGroup: def.group || 'Extensions',
    menuSubgroup: def.subgroup || 'Custom Nodes',
    label: def.label,
    badge: def.id.replace(/[_-]/g, ' ').slice(0, 12).toUpperCase(),
    description: def.description ?? '',
    tone: def.tone ?? 'default',
    stage: def.stage,
    defaultData: () => structuredClone(def.defaultData) as ReturnType<StoryNodeCatalogEntry['defaultData']>,
    exports: def.exports
  }
}

/** Resolves metadata for any built-in OR dynamically registered (Module / extension) Storyboard node. */
export function resolveStoryNodeMeta(kind: string): StoryNodeCatalogEntry | null {
  const builtin = STORY_NODE_BY_KIND[kind as StoryNodeKind]
  if (builtin) return builtin
  const ext = graphNodeRegistry.get(kind)
  return ext && ext.graphScope === 'storyboard' ? toCatalogEntry(ext) : null
}

/** Lists all Storyboard nodes (built-in + dynamically registered via Modules/extensions). */
export function listStoryNodeCatalog(): StoryNodeCatalogEntry[] {
  const out: StoryNodeCatalogEntry[] = [...STORY_NODE_CATALOG]
  const seen = new Set<string>(STORY_NODE_CATALOG.map((e) => e.kind))
  for (const def of graphNodeRegistry.list()) {
    if (def.graphScope !== 'storyboard') continue
    if (seen.has(def.id)) continue
    seen.add(def.id)
    out.push(toCatalogEntry(def))
  }
  return out
}

let anyNode: ExportFields | null = null

/** Every node kind's export declarations together, for data that may belong to any node (sub-graph overrides). */
export function anyNodeExports(): ExportFields {
  anyNode ??= Object.assign({}, ...STORY_NODE_CATALOG.map((entry) => entry.exports ?? {})) as ExportFields
  return anyNode
}

/** True for nodes that take over the stage, and so own a backdrop, a layout and enter/exit transitions. */
export function isStageNode(kind: StoryNodeKind | string): boolean {
  return resolveStoryNodeMeta(kind)?.stage === true
}

/** A board that stops for a screen is a story board; one that never does is a logic board. */
export function isLogicBoard(board: Pick<Storyboard, 'nodes'>): boolean {
  return !board.nodes.some((n) => {
    if (isStageNode(n.kind) || WAITS_FOR_SCREEN.has(n.kind)) return true
    return graphNodeRegistry.get(n.kind)?.waitsForScreen === true
  })
}

/** Nodes that are not stages but still hand over to a screen. */
const WAITS_FOR_SCREEN = new Set<StoryNodeKind>(['dialogue', 'meta_event', 'open_shop', 'open_stage'])
