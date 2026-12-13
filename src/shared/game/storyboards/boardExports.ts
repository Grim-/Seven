import { STORY_NODE_BY_KIND } from './catalog'
import { mapExports, type ExportContext, type ExportRef, type ExportVisit } from './exports'
import type { Storyboard } from './types'

/** Runs `visit` over every reference the board's nodes declare (each node kind's own `exports`), returning the re-pointed board. */
export function mapBoardExports(board: Storyboard, ctx: ExportContext, visit: ExportVisit): Storyboard {
  let changed = false
  const nodes = board.nodes.map((node) => {
    const fields = STORY_NODE_BY_KIND[node.kind]?.exports
    if (!fields) return node
    const data = mapExports(node.data, fields, ctx, visit)
    if (data === node.data) return node
    changed = true
    return { ...node, data }
  })
  return changed ? { ...board, nodes } : board
}

/** Every entry the board's nodes need, by Kind and id, once each. */
export function boardExportRefs(board: Storyboard, ctx: ExportContext): ExportRef[] {
  const out: ExportRef[] = []
  const seen = new Set<string>()
  mapBoardExports(board, ctx, (ref) => {
    const key = `${ref.kind}/${ref.id}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(ref)
    }
    return ref.id
  })
  return out
}
