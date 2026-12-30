import { inlineKey } from '../graphTypes'
import { isMapGraph, type MapGraph } from '../mapGraphs'
import { IMAGE_NODE, IMAGE_PORT } from './nodes/defs/ImageNode'

/** The setting an Image node kept its picture in before the picture was an input. */
const OLD_SETTING = 'image'

/**
 * `graph` with the picture each Image node kept as a setting moved onto its Picture input, graphs carried in its nodes'
 * settings included, and each node moved, by name. An input that already holds a picture keeps it.
 */
export function moveImagePictures(graph: MapGraph): { graph: MapGraph; moved: string[] } {
  const moved: string[] = []
  const nodes = graph.nodes.map((node) => {
    let changed = false
    const params = Object.fromEntries(
      Object.entries(node.params).map(([key, value]) => {
        if (!isMapGraph(value)) return [key, value]
        const inner = moveImagePictures(value)
        if (!inner.moved.length) return [key, value]
        changed = true
        moved.push(...inner.moved.map((m) => `${graph.name} → ${m}`))
        return [key, inner.graph]
      })
    )
    const picture = params[OLD_SETTING]
    if (node.kind === IMAGE_NODE && typeof picture === 'string' && picture.trim()) {
      changed = true
      delete params[OLD_SETTING]
      params[inlineKey(IMAGE_PORT)] ??= picture
      moved.push(node.label || 'Image')
    }
    return changed ? { ...node, params } : node
  })
  return moved.length ? { graph: { ...graph, nodes }, moved } : { graph, moved }
}
