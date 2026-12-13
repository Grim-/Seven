import type { ExportFields } from '../exports'
import type { Storyboard, StoryNodeCatalogEntry, StoryNodeKind } from '../types'
import { COMPOSITE_NODES } from './composites'
import { CONDITION_NODES } from './conditions'
import { DECORATOR_NODES } from './decorators'
import { STORY_LEAF_NODES } from './story'
import { TRIGGER_LEAF_NODES } from './triggers'
import { WORLD_LEAF_NODES } from './world'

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

let anyNode: ExportFields | null = null

/** Every node kind's export declarations together, for data that may belong to any node (sub-graph overrides). */
export function anyNodeExports(): ExportFields {
  anyNode ??= Object.assign({}, ...STORY_NODE_CATALOG.map((entry) => entry.exports ?? {})) as ExportFields
  return anyNode
}

/** True for nodes that take over the stage, and so own a backdrop, a layout and enter/exit transitions. */
export function isStageNode(kind: StoryNodeKind): boolean {
  return STORY_NODE_BY_KIND[kind]?.stage === true
}

/** A board that stops for a screen is a story board; one that never does is a logic board. */
export function isLogicBoard(board: Pick<Storyboard, 'nodes'>): boolean {
  return !board.nodes.some((n) => isStageNode(n.kind) || WAITS_FOR_SCREEN.has(n.kind))
}

/** Nodes that are not stages but still hand over to a screen. */
const WAITS_FOR_SCREEN = new Set<StoryNodeKind>(['dialogue', 'meta_event', 'open_shop', 'open_stage'])
