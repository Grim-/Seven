import {
  domainOf,
  graphConversionRegistry,
  graphTypeRegistry,
  portType,
  portTypeLabel,
  type ConvertContext,
  type PortType,
  type WireResolution
} from './types'
import { typeOfValue, type GraphValue } from './values'

const reject = (reason: string): WireResolution => ({ fit: 'rejected', reason })

const finish = (result: PortType, steps: string[], rule: string): WireResolution =>
  steps.length ? { fit: 'converted', result, steps, rule } : { fit: 'same', result, steps: [], rule }

/** A result carried one value or one per cell, as the target port takes it. */
function withRank(result: PortType, to: PortType, steps: string[], rule: string): WireResolution {
  if (to.rank === 'any' || to.rank === result.rank) return finish(result, steps, rule)
  if (result.rank === 'value') {
    if (!graphTypeRegistry.get(result.type)?.fieldable) return reject(`${portTypeLabel(result)} can't be spread over cells`)
    return finish({ ...result, rank: 'field' }, [...steps, 'the same in every cell'], rule)
  }
  const domain = domainOf(result.type)
  if (domain === 'tile' || domain === 'biome') {
    return reject(`One ${portTypeLabel({ ...result, rank: 'value' })} is needed here, not one per cell: pick a cell with Sample At`)
  }
  return reject('One value is needed here, not one per cell: reduce it with Min, Max, Avg or Sample At')
}

/**
 * How a wire from a `from` output reaches a `to` input: the one place wires are decided. The first
 * registered conversion that covers the pair says what the port receives; then a single value is
 * spread over every cell where the port takes one per cell, and a per-cell value is refused where it
 * takes one value. A pair no conversion covers is refused, with the reason.
 */
export function resolveWire(from: PortType, to: PortType): WireResolution {
  if (!graphTypeRegistry.has(from.type) || !graphTypeRegistry.has(to.type)) return reject('Unknown type')
  const rule = graphConversionRegistry.list().find((r) => r.applies(from, to))
  if (!rule) return reject(`${portTypeLabel(from)} can't go into ${portTypeLabel({ ...to, rank: 'value' })}`)
  const out = rule.resolve(from, to)
  if ('reject' in out) return reject(out.reject)
  const steps = out.step ? [out.step] : []
  return out.spatial ? finish(out.result, steps, rule.id) : withRank(out.result, to, steps, rule.id)
}

/**
 * A value carried over a wire into a port of type `to`, by the same rule `resolveWire` picks; the
 * reason when the wire is refused.
 */
export function convertWire(value: GraphValue, to: PortType, ctx: ConvertContext): { value: GraphValue } | { reason: string } {
  const from = typeOfValue(value)
  const res = resolveWire(from, to)
  if (res.fit === 'rejected') return { reason: res.reason }
  const rule = graphConversionRegistry.get(res.rule)
  if (!rule) return { reason: 'Unknown conversion' }
  return { value: rule.convert(value, from, res.result, ctx) }
}

const lanesOf = (port: PortType) => graphTypeRegistry.get(port.type)?.lanes ?? 0

/** Domains whose values are fixed codes: math picks among them, never mixes them. */
export const CODE_DOMAINS: readonly string[] = ['tile', 'biome']

/**
 * What a math node gives for these operands: a Map if any is a Map; else a Biome / Tile if any is one
 * (a Biome when both are wired, a Tile on a Biome being a constant Biome); else the widest number
 * wired in (a continuous one over a whole number of the same width). Controls (T, Edge, Exponent…)
 * never set the type: they only make the result per cell when they are.
 */
export function polyLift(inputs: readonly PortType[], controls: readonly PortType[] = []): PortType {
  const rank = [...inputs, ...controls].some((i) => i.rank === 'field') ? 'field' : 'value'
  if (inputs.some((i) => i.type === 'map')) return portType('map')
  const codes = inputs.map((i) => domainOf(i.type) ?? '').filter((d) => CODE_DOMAINS.includes(d))
  if (codes.length) return portType(codes.includes('biome') ? 'biome' : 'tile', rank)
  const numbers = inputs.filter((i) => domainOf(i.type) === 'number')
  const widest = numbers.reduce<PortType | null>((best, i) => {
    if (!best || lanesOf(i) > lanesOf(best)) return i
    const tie = lanesOf(i) === lanesOf(best)
    return tie && graphTypeRegistry.get(best.type)?.discrete && !graphTypeRegistry.get(i.type)?.discrete ? i : best
  }, null)
  return portType(widest?.type ?? 'float', rank)
}
