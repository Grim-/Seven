import { IMAGE_TYPE, inlineKey, nodeInputs, nodeParamFields } from '../graphTypes'
import { mapNodeRegistry } from '../extensions/mapGen/nodes'
import { isMapGraph, subgraphIds, type MapGraph } from '../mapGraphs'
import { PICTURE_CONTROL } from './controls'
import { mapGraphLibrary } from './nodes/library'

const named = (raw: unknown): string[] => (typeof raw === 'string' && raw.trim() ? [raw.trim()] : [])

/**
 * The file id of every picture a graph can read, once each: those its properties and its nodes' Image inputs hold, those
 * set through a picture setting, and those of the graphs it runs or carries inside it.
 */
export function picturesIn(graph: MapGraph, seen: Set<string> = new Set()): string[] {
  const own = (graph.properties ?? []).flatMap((p) => (p.type === IMAGE_TYPE ? named(p.value) : []))
  const onNodes = graph.nodes.flatMap((node) => {
    const def = mapNodeRegistry.get(node.kind)
    const inside = Object.values(node.params).filter(isMapGraph).flatMap((g) => picturesIn(g, seen))
    if (!def) return inside
    const inputs = nodeInputs(def, node.params).flatMap((i) => (i.type.type === IMAGE_TYPE ? named(node.params[inlineKey(i.id)]) : []))
    const settings = nodeParamFields(def, node.params).flatMap((f) => ('control' in f && f.control?.id === PICTURE_CONTROL ? named(node.params[f.id]) : []))
    return [...inputs, ...settings, ...inside]
  })
  const run = subgraphIds(graph).flatMap((id) => {
    if (seen.has(id)) return []
    seen.add(id)
    const sub = mapGraphLibrary.get(id)?.graph
    return sub ? picturesIn(sub, seen) : []
  })
  return [...new Set([...own, ...onNodes, ...run])]
}
