import type { StoryNodeCatalogEntry, StoryNodeContext, StoryNodeKind } from '../types'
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

/** True for nodes that take over the stage, and so own a backdrop, a layout and enter/exit transitions. */
export function isStageNode(kind: StoryNodeKind): boolean {
  return STORY_NODE_BY_KIND[kind]?.stage === true
}

export function storyNodesForContext(context: StoryNodeContext): StoryNodeCatalogEntry[] {
  return STORY_NODE_CATALOG.filter((n) => n.contexts.includes(context))
}
