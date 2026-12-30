import { BUILTIN_BOARD_NODE_OWNER, boardNodeRegistry, type BoardNodeSpec } from '../../../extensions/nodes/registry'
import { logicNodeRegistry } from '../../../extensions/logicBoards/nodes'
import type { ExportFields } from '../exports'
import type { Storyboard, StoryNodeCatalogEntry, StoryNodeCategory, StoryNodeKind } from '../types'

// Built-in board nodes, one class per file, each registered with owner `BUILTIN_BOARD_NODE_OWNER`.
import.meta.glob('../nodes/defs/*.ts', { eager: true })

/** A built-in board node (registered by Seven, not an extension). */
export function builtinBoardNode(kind: string): BoardNodeSpec | undefined {
  if (boardNodeRegistry.ownerOf(kind) !== BUILTIN_BOARD_NODE_OWNER) return undefined
  return boardNodeRegistry.get(kind)
}

/** Every built-in node, in menu order (the registry lists by `order`). */
export const STORY_NODE_CATALOG: readonly StoryNodeCatalogEntry[] = boardNodeRegistry
  .list()
  .filter((def) => def.graphScope === 'storyboard' && builtinBoardNode(def.id))
  .map(toCatalogEntry)

export const STORY_NODE_BY_KIND: Record<StoryNodeKind, StoryNodeCatalogEntry> = Object.fromEntries(
  STORY_NODE_CATALOG.map((entry) => [entry.kind, entry])
) as Record<StoryNodeKind, StoryNodeCatalogEntry>

function toCatalogEntry(def: BoardNodeSpec): StoryNodeCatalogEntry {
  const validCats = new Set<StoryNodeCategory>(['composite', 'decorator', 'condition', 'leaf'])
  const category: StoryNodeCategory = def.category ?? (validCats.has(def.group as StoryNodeCategory)
    ? (def.group as StoryNodeCategory)
    : 'leaf')
  return {
    kind: def.id as StoryNodeKind,
    category,
    menuGroup: def.group || 'Extensions',
    menuSubgroup: def.subgroup || 'Custom Nodes',
    label: def.label,
    badge: def.badge ?? def.id.replace(/[_-]/g, ' ').slice(0, 12).toUpperCase(),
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
  const ext = boardNodeRegistry.get(kind)
  return ext && ext.graphScope === 'storyboard' ? toCatalogEntry(ext) : null
}

/** A node whose type nothing registers now: it was removed, or its Module is off. Boards keep it exactly as it was saved. */
export function isMissingNode(kind: string): boolean {
  return !boardNodeRegistry.get(kind) && !logicNodeRegistry.get(kind)
}

/** What a missing node says of itself wherever it is shown. */
export const MISSING_NODE_TEXT = 'This node no longer exists, or its Module is off. It is kept as it was, and skipped when the board runs.'

/** Lists all Storyboard nodes (built-in + dynamically registered via Modules/extensions). */
export function listStoryNodeCatalog(): StoryNodeCatalogEntry[] {
  const out: StoryNodeCatalogEntry[] = [...STORY_NODE_CATALOG]
  const seen = new Set<string>(STORY_NODE_CATALOG.map((e) => e.kind))
  for (const def of boardNodeRegistry.list()) {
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

/**
 * True when a board is a Logic Board. Respects explicit `boardKind` first;
 * falls back to node inspection only for legacy boards saved before `boardKind` existed.
 */
export function isLogicBoard(board: Pick<Storyboard, 'nodes' | 'boardKind'>): boolean {
  if (board.boardKind === 'logic') return true
  if (board.boardKind === 'storyboard') return false
  return !board.nodes.some((n) => {
    if (isStageNode(n.kind) || isMissingNode(n.kind)) return true
    return boardNodeRegistry.get(n.kind)?.waitsForScreen === true
  })
}
