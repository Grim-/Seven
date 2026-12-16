import type { GraphInputSpec, GraphNodeIO, GraphNodeResult, GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { GRADIENT_OUT, UNIT, bend, gradientField } from '../gradientField'
import { MAP_INPUT, SIZE_INPUT, floatIn, laneAt, perCell, sizeIn, vec2In } from '../io'

export class RadialGradientNode extends MapNodeDef {
  readonly id = 'gradient_radial'
  readonly label = 'Radial Gradient'
  readonly group = 'Inputs'
  readonly order = 14
  readonly description = 'Is 1 at a centre point, falling to 0 at Radius. Every setting can differ per cell.'
  readonly inputs: readonly GraphInputSpec[] = [
    MAP_INPUT,
    SIZE_INPUT,
    perCell(vec2In('center', 'Centre', [0.5, 0.5], UNIT, 'X, Y as shares of the map')),
    perCell(floatIn('radius', 'Radius', 0.5, { min: 0.01, max: 1.5, step: 0.01 }, 'Share of the map’s shorter side')),
    perCell(floatIn('power', 'Falloff', 1, { min: 0.1, max: 4, step: 0.05 }, 'Below 1 falls slow, above 1 fast'))
  ]
  readonly outputs: readonly GraphOutputSpec[] = GRADIENT_OUT

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const { width, height } = sizeIn(io)
    const cx = laneAt(io, 'center', 0.5, 0)
    const cy = laneAt(io, 'center', 0.5, 1)
    const radius = laneAt(io, 'radius', 0.5)
    const power = laneAt(io, 'power', 1)
    const side = Math.min(width, height)
    return {
      out: gradientField(width, height, (x, y, cell) => {
        const r = Math.max(1e-6, radius(cell, width)) * side
        return bend(1 - Math.min(1, Math.hypot((x - cx(cell, width)) * width, (y - cy(cell, width)) * height) / r), power(cell, width))
      })
    }
  }
}

registerMapNode(new RadialGradientNode())
