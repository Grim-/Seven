import { discoverAnchors } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldValue, numIn } from '../io'
import { FloatPort, IntPort, MapPort } from '../ports'

export class LandmarksNode extends MapNodeDef {
  readonly id = 'semantic_anchors'
  readonly label = 'Landmarks'
  readonly group = 'Select & Analyze'
  readonly order = 340
  readonly description = 'Finds landmark spots (spawn, boss, shrine, peaks, shores…) on a map and writes their IDs (1..N) onto a grid.'
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('in', 'Map', { hint: 'The map to find landmark spots on.' }),
    new IntPort('maxAnchors', 'Max Markers', { default: 12, span: { min: 1, max: 32, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatPort('anchors', 'Landmarks', { hint: 'ID grid (0 = empty, 1..N = landmark spots). Join them with Carve Path.' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    if (src?.kind !== 'map') return {}
    const { width, height } = src.map
    const places = Object.values(discoverAnchors(src.map).places).slice(0, Math.max(1, Math.round(numIn(io, 'maxAnchors', 12))))
    const values = new Float32Array(width * height)
    places.forEach((p, i) => {
      const x = Math.max(0, Math.min(width - 1, Math.round(p.x)))
      const y = Math.max(0, Math.min(height - 1, Math.round(p.y)))
      values[y * width + x] = i + 1
    })
    return { anchors: fieldValue(width, height, values) }
  }
}

registerMapNode(new LandmarksNode())
