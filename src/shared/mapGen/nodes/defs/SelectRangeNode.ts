import { blurField } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { eachField, extentOf, numIn } from '../io'
import { POLY_IN, sameAsIn } from '../polyIn'
import { FloatPort, IntPort, PolyPort, Vec2Port } from '../ports'

export class SelectRangeNode extends MapNodeDef {
  readonly id = 'select_range'
  readonly label = 'Select Range'
  readonly group = 'Select & Analyze'
  readonly order = 300
  readonly description =
    'Soft selection of where values sit inside a range of their own low..high span (0..1). Falloff fades it over that much of the span outside the range; Blur softens it across tiles.'
  readonly inputs: readonly MapInputSpec[] = [
    POLY_IN,
    new Vec2Port('range', 'Range', { default: [0.45, 0.7], span: { min: 0, max: 1, step: 0.01 } }),
    new FloatPort('falloff', 'Falloff', { default: 0.05, span: { min: 0, max: 0.5, step: 0.01 } }),
    new IntPort('blur', 'Blur', { default: 0, span: { min: 0, max: 16, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('mask', 'Selection', { hint: '1 in range, fading to 0' })]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'mask')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const a = numIn(io, 'range', 0.45, 0)
    const b = numIn(io, 'range', 0.7, 1)
    const from = Math.min(a, b)
    const to = Math.max(a, b)
    const falloff = numIn(io, 'falloff', 0.05)
    const blur = Math.round(numIn(io, 'blur', 0))
    const mask = eachField(io, io.input('in'), (values, w, h) => {
      const { lo, hi } = extentOf(values)
      const sel = values.map((v) => {
        const n = (v - lo) / (hi - lo)
        const outside = n < from ? from - n : n > to ? n - to : 0
        return outside === 0 ? 1 : falloff > 0 ? Math.max(0, 1 - outside / falloff) : 0
      })
      return blurField(sel, w, h, blur)
    })
    return mask ? { mask } : {}
  }
}

registerMapNode(new SelectRangeNode())
