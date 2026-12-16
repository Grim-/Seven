import { discoverAnchors } from 'agent_map_gen'
import type { GraphInputSpec, GraphNodeIO, GraphNodeResult, GraphOutputSpec, ShapeCollection } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { intIn, numIn } from '../io'
import { requiredMap } from '../passKit'

export class LandmarksNode extends MapNodeDef {
  readonly id = 'semantic_anchors'
  readonly label = 'Landmarks'
  readonly group = 'Select'
  readonly order = 340
  readonly description = 'Finds named spots (spawn, boss, shrine, peaks, shores…) on a map: each a one-cell shape tagged with its role.'
  readonly inputs: readonly GraphInputSpec[] = [requiredMap('in', 'Map', 'The map to find landmark spots on.'), intIn('maxAnchors', 'Max Markers', 12, { min: 1, max: 32, step: 1 })]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'anchors', label: 'Landmarks', hint: 'One shape per spot. Join them with Carve Path.', type: { type: 'shapes', rank: 'value' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    if (src?.kind !== 'map') return {}
    const { width, height } = src.map
    const places = Object.values(discoverAnchors(src.map).places).slice(0, Math.max(1, Math.round(numIn(io, 'maxAnchors', 12))))
    const index = new Int32Array(width * height)
    const items = places.map((p, i) => {
      const x = Math.max(0, Math.min(width - 1, Math.round(p.x)))
      const y = Math.max(0, Math.min(height - 1, Math.round(p.y)))
      index[y * width + x] = i + 1
      return { id: p.id, label: p.name || p.id, tags: [p.role || 'landmark'], bounds: { x, y, width: 1, height: 1 }, center: { x, y } }
    })
    const shapes: ShapeCollection = { width, height, items, index }
    return { anchors: { kind: 'shapes', shapes } }
  }
}

registerMapNode(new LandmarksNode())
