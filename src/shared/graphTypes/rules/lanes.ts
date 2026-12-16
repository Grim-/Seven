import { domainOf, graphTypeRegistry, registerGraphConversion, type GraphTypeDef, type PortType } from '../types'
import { mapComp, numberValue, type Comp } from '../values'

const def = (port: PortType): GraphTypeDef | undefined => graphTypeRegistry.get(port.type)

/** Two types that are views of each other's lanes (Color and Vector4). */
const sameLanes = (a: GraphTypeDef, b: GraphTypeDef) => a.viewOf === b.id || b.viewOf === a.id || (!!a.viewOf && a.viewOf === b.viewOf)

/** A number of `from` lanes fitted to `to` lanes. */
function laneStep(from: GraphTypeDef, to: GraphTypeDef): string | undefined {
  const m = from.lanes ?? 1
  const n = to.lanes ?? 1
  if (m === n) return sameLanes(from, to) ? undefined : `read as ${to.label}`
  if (m === 1) return 'copied to every lane'
  if (n === 1) return `first lane (${from.parts?.[0] ?? 'x'})`
  if (m > n) return `first ${n} lanes`
  return to.id === 'color' ? 'lanes kept, alpha 1' : 'lanes kept, the rest 0'
}

/** A continuous number made whole or a flag. */
function discreteStep(to: GraphTypeDef, from: PortType): string {
  if (to.id === 'bool') return from.rank === 'field' ? '1 where above 0' : 'on when not 0'
  return 'rounded to a whole number'
}

registerGraphConversion({
  id: 'lanes',
  order: 10,
  applies: (from, to) => domainOf(from.type) === 'number' && domainOf(to.type) === 'number',
  resolve(from, to) {
    const f = def(from)
    const t = def(to)
    if (!f || !t) return { reject: 'Unknown type' }
    const steps: string[] = []
    if (t.discrete && !f.discrete) {
      if ((f.lanes ?? 1) > 1) steps.push(`first lane (${f.parts?.[0] ?? 'x'})`)
      steps.push(discreteStep(t, from))
    } else if (f.discrete && !t.discrete) {
      steps.push('as a number')
      if ((t.lanes ?? 1) > 1) steps.push('copied to every lane')
    } else if (f.discrete && t.discrete) {
      steps.push(t.id === 'bool' ? 'on when not 0' : 'on = 1, off = 0')
    } else {
      const step = laneStep(f, t)
      if (step) steps.push(step)
    }
    return { result: { type: to.type, rank: from.rank }, step: steps.join(', ') || undefined }
  },
  convert(value, from, to) {
    if (value.kind !== 'number') return value
    const f = def(from)
    const t = def(to)
    const n = t?.lanes ?? 1
    const first = value.lanes[0] ?? 0
    if (t?.discrete) {
      const asBool = (v: number) => (from.rank === 'field' && !f?.discrete ? (v > 0 ? 1 : 0) : v !== 0 ? 1 : 0)
      return numberValue(to.type, [mapComp(first, to.type === 'bool' ? asBool : Math.round)])
    }
    const lanes = value.lanes
    const m = lanes.length
    if (m === 1) return numberValue(to.type, new Array<Comp>(n).fill(first))
    return numberValue(
      to.type,
      Array.from({ length: n }, (_, i) => lanes[i] ?? (i === 3 && to.type === 'color' ? 1 : 0))
    )
  }
})
