import type { GraphInputSpec, GraphNodeIO, GraphNodeResult, GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { GRADIENT_OUT, UNIT, bend, gradientField } from '../gradientField'
import { MAP_INPUT, SIZE_INPUT, floatIn, laneAt, perCell, sizeIn, vec2In } from '../io'

export class LinearGradientNode extends MapNodeDef {
  readonly id = 'gradient_linear'
  readonly label = 'Linear Gradient'
  readonly group = 'Inputs'
  readonly order = 13
  readonly description = 'Runs from 0 to 1 across the map in a direction (0° = left to right, 90° = top to bottom). Every setting can differ per cell.'
  readonly inputs: readonly GraphInputSpec[] = [
    MAP_INPUT,
    SIZE_INPUT,
    perCell(floatIn('angle', 'Angle', 90, { min: 0, max: 360, step: 1 }, 'Degrees')),
    { ...perCell(vec2In('range', 'Start – End', [0, 1], UNIT, 'Where it starts and ends, as shares of the way across')), partLabels: ['Start', 'End'] },
    perCell(floatIn('power', 'Falloff', 1, { min: 0.1, max: 4, step: 0.05 }, 'Below 1 rises fast, above 1 slow'))
  ]
  readonly outputs: readonly GraphOutputSpec[] = GRADIENT_OUT

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const { width, height } = sizeIn(io)
    const angle = laneAt(io, 'angle', 90)
    const start = laneAt(io, 'range', 0, 0)
    const end = laneAt(io, 'range', 1, 1)
    const power = laneAt(io, 'power', 1)
    return {
      out: gradientField(width, height, (x, y, cell) => {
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
