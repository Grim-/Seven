import { builtinBoardNode } from './catalog'
import type { ExposableFieldSpec, StoryNode } from './types'
import { resolveSceneLines, resolveVarOps } from './vars'

/**
 * Typed per-kind fields exposed on child nodes so parent `Sub-Graph` nodes show real defaults
 * and real Seven pickers immediately without mutating the reusable template sub-graph.
 */
export function exposableFieldsForNode(node: StoryNode): ExposableFieldSpec[] {
  const own = builtinBoardNode(node.kind)?.exposable ?? []
  return [{ key: 'title', label: 'Node Title', kind: 'text' }, ...own]
}

export function readNodeFieldValue(node: StoryNode, key: string): string | number | boolean {
  if (key === 'title') return node.title
  if (
    node.kind === 'scene_line' &&
    (key === 'speakerSheet' || key === 'speakerName' || key === 'speakerImage' || key === 'text')
  ) {
    const first = resolveSceneLines(node.data)[0]
    if (first) {
      const val = first[key]
      if (typeof val === 'string') return val
    }
  }
  if (node.kind === 'set_var' && (key === 'varName' || key === 'varValue')) {
    const first = resolveVarOps(node.data)[0]
    if (first) return first[key]
  }
  const raw = (node.data as Record<string, unknown>)[key]
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return raw
  return ''
}
