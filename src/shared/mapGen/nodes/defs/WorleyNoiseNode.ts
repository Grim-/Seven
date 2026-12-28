import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { GraphNodeIO, GraphNodeLook, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { worleyField, type WorleyMetric } from '../../noiseOps'
import { SIZE_INPUT, placedUnlessSized, fieldValue, numIn, pickIn, sizeIn } from '../io'
import { FloatPort, RangePort } from '../ports'

export class WorleyNoiseNode extends MapNodeDef {
  readonly id = 'noise_worley'
  readonly label = 'Worley / Voronoi Noise'
  readonly group = 'Fields & Noise'
  readonly order = 41
  readonly seeded = true
  readonly description =
    'Lightweight cellular Voronoi noise: outputs nearest distance (F1), second nearest (F2), crisp cell borders (Edge = F2 − F1), and a standard Cell ID grid that plugs straight into Randomize Biome or Select Shapes.'
  readonly inputs: readonly MapInputSpec[] = [
    new RangePort('scale', 'Scale', { section: 'Cells', default: [0.04, 0.1], span: { min: 0.005, max: 0.4, step: 0.005 } }),
    new FloatPort('jitter', 'Jitter', { section: 'Cells', default: 0.85, span: { min: 0, max: 1, step: 0.05 }, hint: '0 = regular square grid, 1 = organic cellular layout.' }),
    SIZE_INPUT
  ]
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'metric',
      label: 'Distance Metric',
      default: 'euclidean',
      group: 'Cells',
      options: [
        { value: 'euclidean', label: 'Euclidean (Organic)' },
        { value: 'manhattan', label: 'Manhattan (Diamonds)' },
        { value: 'chebyshev', label: 'Chebyshev (Crystals / Blocks)' }
      ]
    }
  ]
  readonly placed = placedUnlessSized
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('f1', 'F1 (Nearest)', { hint: 'Distance to nearest cell center, 0–1.' }),
    new FloatPort('f2', 'F2 (Second)', { hint: 'Distance to second nearest cell center, 0–1.' }),
    new FloatPort('edge', 'Edge (F2 − F1)', { hint: '0 along cell cracks/borders, rising toward cell centers.' }),
    new FloatPort('cellId', 'Cell IDs', { hint: 'One ID per Voronoi cell — plugs into Randomize Biome or Select Shapes.' })
  ]
  readonly look: GraphNodeLook = { picture: 'edge' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const { column, row, width: w, height: h } = sizeIn(io)
    const scale = Math.max(0.002, pickIn(io, 'scale', 0.06))
    const jitter = Math.max(0, Math.min(1, numIn(io, 'jitter', 0.85)))
    const rawMetric = String(io.param('metric') ?? 'euclidean')
    const metric: WorleyMetric = rawMetric === 'manhattan' || rawMetric === 'chebyshev' ? rawMetric : 'euclidean'
    const res = worleyField(io.seed + 5231, column, row, w, h, { scale, jitter, metric })
    return {
      f1: fieldValue(w, h, res.f1),
      f2: fieldValue(w, h, res.f2),
      edge: fieldValue(w, h, res.edge),
      cellId: fieldValue(w, h, res.cellId)
    }
  }
}

registerMapNode(new WorleyNoiseNode())
