import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { GRADIENT_OUT, UNIT, bend, gradientField } from '../gradientField'
import { SIZE_INPUT, placedUnlessSized, laneAt, sizeIn } from '../io'
import { FloatPort, Vec2Port } from '../ports'

export class LinearGradientNode extends MapNodeDef {
  readonly id = 'gradient_linear'
  readonly label = 'Linear Gradient'
  readonly group = 'Fields & Noise'
  readonly order = 13
  readonly description = 'Runs from 0 to 1 across the map in a direction (0° = left to right, 90° = top to bottom). Every setting can differ per cell.'
  readonly inputs: readonly MapInputSpec[] = [
    new FloatPort('angle', 'Angle', { default: 90, span: { min: 0, max: 360, step: 1 }, hint: 'Degrees' }),
    new Vec2Port('range', 'Start – End', { default: [0, 1], span: UNIT, hint: 'Where it starts and ends, as shares of the way across', partLabels: ['Start', 'End'] }),
    new FloatPort('power', 'Falloff', { default: 1, span: { min: 0.1, max: 4, step: 0.05 }, hint: 'Below 1 rises fast, above 1 slow' }),
    SIZE_INPUT
  ]
  readonly placed = placedUnlessSized
  readonly outputs: readonly MapOutputSpec[] = GRADIENT_OUT

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const cells = sizeIn(io)
    const { width } = cells
    const angle = laneAt(io, 'angle', 90)
    const start = laneAt(io, 'range', 0, 0)
    const end = laneAt(io, 'range', 1, 1)
    const power = laneAt(io, 'power', 1)
    return {
      out: gradientField(cells, (x, y, cell) => {
        const a = (angle(cell, width) * Math.PI) / 180
        const [dx, dy] = [Math.cos(a), Math.sin(a)]
        const reach = Math.abs(dx) + Math.abs(dy)
        const from = start(cell, width)
        const span = end(cell, width) - from || 1e-6
        return bend(Math.max(0, Math.min(1, (((x - 0.5) * dx + (y - 0.5) * dy) / reach + 0.5 - from) / span)), power(cell, width))
      })
    }
  }
}

registerMapNode(new LinearGradientNode())
