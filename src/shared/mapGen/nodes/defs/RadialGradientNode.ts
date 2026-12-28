import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { GRADIENT_OUT, UNIT, bend, gradientField } from '../gradientField'
import { SIZE_INPUT, placedUnlessSized, laneAt, sizeIn } from '../io'
import { FloatPort, Vec2Port, radiusPort } from '../ports'

export class RadialGradientNode extends MapNodeDef {
  readonly id = 'gradient_radial'
  readonly label = 'Radial Gradient'
  readonly group = 'Fields & Noise'
  readonly order = 14
  readonly description = 'Is 1 at a centre point, falling to 0 at Radius. Every setting can differ per cell.'
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2Port('center', 'Centre', { default: [0.5, 0.5], span: UNIT, hint: 'X, Y as shares of the map' }),
    radiusPort({ default: 0.5, span: { min: 0.01, max: 1.5, step: 0.01 } }),
    new FloatPort('power', 'Falloff', { default: 1, span: { min: 0.1, max: 4, step: 0.05 }, hint: 'Below 1 falls slow, above 1 fast' }),
    SIZE_INPUT
  ]
  readonly placed = placedUnlessSized
  readonly outputs: readonly MapOutputSpec[] = GRADIENT_OUT

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const cells = sizeIn(io)
    const { width } = cells
    const whole = cells.whole
    const cx = laneAt(io, 'center', 0.5, 0)
    const cy = laneAt(io, 'center', 0.5, 1)
    const radius = laneAt(io, 'radius', 0.5)
    const power = laneAt(io, 'power', 1)
    const side = Math.min(whole.width, whole.height)
    return {
      out: gradientField(cells, (x, y, cell) => {
        const r = Math.max(1e-6, radius(cell, width)) * side
        return bend(1 - Math.min(1, Math.hypot((x - cx(cell, width)) * whole.width, (y - cy(cell, width)) * whole.height) / r), power(cell, width))
      })
    }
  }
}

registerMapNode(new RadialGradientNode())
