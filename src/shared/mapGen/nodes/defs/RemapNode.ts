import { sampleCurve } from '@shared/curves'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { VfxCurveStop } from '@shared/vfx'
import { eachField, extentOf, numIn, vec2In } from '../io'
import { POLY_IN, sameAsIn } from '../polyIn'
import { PolyPort } from '../ports'

const LINEAR: VfxCurveStop[] = [
  { t: 0, value: 0 },
  { t: 1, value: 1 }
]

export class RemapNode extends MapNodeDef {
  readonly id = 'remap'
  readonly label = 'Remap'
  readonly group = 'Math'
  readonly order = 220
  readonly description =
    "Reshapes values through a curve. Input Range picks the part of the value's own low..high span that feeds the curve (0..1); Output Range scales the result."
  readonly inputs: readonly MapInputSpec[] = [
    POLY_IN,
    vec2In('input', 'Input Range', [0, 1], { min: 0, max: 1, step: 0.01 }),
    vec2In('output', 'Output Range', [0, 1], { min: -1, max: 1, step: 0.01 })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Out', { hint: 'The reshaped values, the same type as wired in.' })]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'curve', id: 'curve', label: 'Curve', min: 0, max: 1, default: LINEAR, group: 'Remap' }]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const inLo = numIn(io, 'input', 0, 0)
    const span = numIn(io, 'input', 1, 1) - inLo || 1e-6
    const outLo = numIn(io, 'output', 0, 0)
    const outHi = numIn(io, 'output', 1, 1)
    const raw = io.param('curve')
    const curve = Array.isArray(raw) ? (raw as VfxCurveStop[]) : LINEAR
    const out = eachField(io, io.input('in'), (values) => {
      const { lo, hi } = extentOf(values)
      return values.map((v) => {
        const t = Math.max(0, Math.min(1, ((v - lo) / (hi - lo) - inLo) / span))
        return outLo + sampleCurve(curve, t, t) * (outHi - outLo)
      })
    })
    return out ? { out } : {}
  }
}

registerMapNode(new RemapNode())
