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

/**
 * How a wire from a `from` output reaches a `to` input: the one place wires are decided. The first
 * registered conversion that covers the pair says what the port receives. A pair no conversion covers
 * is refused, with the reason.
 */
export function resolveWire(from: PortType, to: PortType): WireResolution {
  if (!graphTypeRegistry.has(from.type) || !graphTypeRegistry.has(to.type)) return reject('Unknown type')
  const rule = graphConversionRegistry.list().find((r) => r.applies(from, to))
  if (!rule) return reject(`${portTypeLabel(from)} can't go into ${portTypeLabel(to)}`)
  const out = rule.resolve(from, to)
  if ('reject' in out) return reject(out.reject)
  const steps = out.step ? [out.step] : []
  return finish(out.result, steps, rule.id)
}

/**
 * A value carried over a wire into a port of type `to`, by the same rule `resolveWire` picks; the
 * reason when the wire is refused.
 */
export function convertWire(value: GraphValue, to: PortType, ctx: ConvertContext): { value: GraphValue; rolled?: boolean } | { reason: string } {
  const from = typeOfValue(value)
  const res = resolveWire(from, to)
  if (res.fit === 'rejected') return { reason: res.reason }
  const rule = graphConversionRegistry.get(res.rule)
  if (!rule) return { reason: 'Unknown conversion' }
  return { value: rule.convert(value, from, res.result, ctx), ...(rule.rolls ? { rolled: true } : {}) }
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
export function polyLift(inputs: readonly PortType[]): PortType {
  if (inputs.some((i) => i.type === 'map')) return portType('map')
  const codes = inputs.map((i) => domainOf(i.type) ?? '').filter((d) => CODE_DOMAINS.includes(d))
  if (codes.length) return portType(codes.includes('biome') ? 'biome' : 'tile')
  const numbers = inputs.filter((i) => domainOf(i.type) === 'number')
  const widest = numbers.reduce<PortType | null>((best, i) => {
    if (!best || lanesOf(i) > lanesOf(best)) return i
    const tie = lanesOf(i) === lanesOf(best)
    return tie && graphTypeRegistry.get(best.type)?.discrete && !graphTypeRegistry.get(i.type)?.discrete ? i : best
  }, null)
  return portType(widest?.type ?? 'float')
}
