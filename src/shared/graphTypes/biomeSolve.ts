import { biomeOfCode, type MapGenBiomeCondition, type MapGenBiomeRule } from '../extensions/mapGen/materials'
import { biomeTileAt, tileCodeOf } from './biomes'
import { COAST_CLASS } from './map'
import type { MapValue } from './values'

/** Where one channel may lie. */
interface Span {
  lo: number
  loOpen: boolean
  hi: number
  hiOpen: boolean
}

/** What a cell's values must be: a span per channel, the coast classes it may have. */
interface Needs {
  spans: Record<string, Span>
  coast: number[] | null
}

const ANY: Span = { lo: -Infinity, loOpen: false, hi: Infinity, hiOpen: false }
const ALL_COAST = Object.values(COAST_CLASS)

function meet(a: Span, b: Span): Span | null {
  const lo = Math.max(a.lo, b.lo)
  const hi = Math.min(a.hi, b.hi)
  const loOpen = (a.lo === lo && a.loOpen) || (b.lo === lo && b.loOpen)
  const hiOpen = (a.hi === hi && a.hiOpen) || (b.hi === hi && b.hiOpen)
  if (lo > hi || (lo === hi && (loOpen || hiOpen))) return null
  return { lo, loOpen, hi, hiOpen }
}

/** A field condition as the span it holds over; null when it never holds. */
function spanOf(cond: Extract<MapGenBiomeCondition, { field: string }>): Span | null {
  const bounds: Span[] = [
    ...(cond.gt !== undefined ? [{ lo: cond.gt, loOpen: true, hi: Infinity, hiOpen: false }] : []),
    ...(cond.gte !== undefined ? [{ lo: cond.gte, loOpen: false, hi: Infinity, hiOpen: false }] : []),
    ...(cond.lt !== undefined ? [{ lo: -Infinity, loOpen: false, hi: cond.lt, hiOpen: true }] : []),
    ...(cond.lte !== undefined ? [{ lo: -Infinity, loOpen: false, hi: cond.lte, hiOpen: false }] : [])
  ]
  return bounds.reduce<Span | null>((s, b) => s && meet(s, b), ANY)
}

/** The spans outside a span: where the condition fails. */
function outside(s: Span): Span[] {
  const out: Span[] = []
  if (s.lo > -Infinity) out.push({ lo: -Infinity, loOpen: false, hi: s.lo, hiOpen: !s.loOpen })
  if (s.hi < Infinity) out.push({ lo: s.hi, loOpen: !s.hiOpen, hi: Infinity, hiOpen: false })
  return out
}

function withSpan(needs: Needs, field: string, s: Span): Needs | null {
  const met = meet(needs.spans[field] ?? ANY, s)
  return met ? { ...needs, spans: { ...needs.spans, [field]: met } } : null
}

function withCoast(needs: Needs, allowed: (c: number) => boolean): Needs | null {
  const coast = (needs.coast ?? ALL_COAST).filter(allowed)
  return coast.length ? { ...needs, coast } : null
}

/** The needs with a condition holding, or null when it can't (or reads a channel the map lacks). */
function holding(needs: Needs, cond: MapGenBiomeCondition, map: MapValue): Needs | null {
  if ('band' in cond) return map.categories.coast ? withCoast(needs, (c) => c === COAST_CLASS[cond.band]) : null
  const span = spanOf(cond)
  return span && map.channels[cond.field] ? withSpan(needs, cond.field, span) : null
}

/** Every way the needs can be narrowed so a condition fails. */
function failing(needs: Needs, cond: MapGenBiomeCondition, map: MapValue): Needs[] {
  if ('band' in cond) {
    if (!map.categories.coast) return [needs]
    const without = withCoast(needs, (c) => c !== COAST_CLASS[cond.band])
    return without ? [without] : []
  }
  const span = spanOf(cond)
  if (!span || !map.channels[cond.field]) return [needs]
  return outside(span).flatMap((s) => withSpan(needs, cond.field, s) ?? [])
}

/** Needs that also keep every rule in `earlier` from holding, tried from the first. */
function keepFailing(needs: Needs, earlier: readonly MapGenBiomeRule[], map: MapValue): Needs | null {
  const [rule, ...rest] = earlier
  if (!rule) return needs
  for (const cond of rule.when) {
    for (const next of failing(needs, cond, map)) {
      const kept = keepFailing(next, rest, map)
      if (kept) return kept
    }
  }
  return null
}

const f32 = new Float32Array(1)
const bits = new Int32Array(f32.buffer)

/** The float32 next to `x`, up or down. */
function stepFrom(x: number, up: boolean): number {
  f32[0] = x
  const v = f32[0]
  if (up ? v > x : v < x) return v
  if (v === 0) {
    bits[0] = 1
    return up ? f32[0] : -f32[0]
  }
  bits[0] += v > 0 === up ? 1 : -1
  return f32[0]
}

/** The float32 in a span nearest to `x`. */
function nearestIn(s: Span, x: number): number {
  const v = Math.fround(x)
  const aboveLo = s.loOpen ? v > s.lo : v >= s.lo
  const belowHi = s.hiOpen ? v < s.hi : v <= s.hi
  if (aboveLo && belowHi) return v
  if (!aboveLo) {
    const lo = Math.fround(s.lo)
    return (s.loOpen ? lo > s.lo : lo >= s.lo) ? lo : stepFrom(s.lo, true)
  }
  const hi = Math.fround(s.hi)
  return (s.hiOpen ? hi < s.hi : hi <= s.hi) ? hi : stepFrom(s.hi, false)
}

/**
 * Sets cell `i` of `map` (changed in place) to `code` the way its Biome would give it: the values its first rule
 * that gives `code` needs, moved as little as they can be, with every earlier rule kept from holding. A cell that is
 * one Tile (Biome code 0) just becomes `code`. False, changing nothing, when its Biome can't give `code` there.
 */
export function setCellTile(map: MapValue, i: number, code: number): boolean {
  const id = map.biome.id[i]
  const biome = id ? biomeOfCode(id) : undefined
  if (!biome || biome.code === 0) {
    map.biome.main[i] = code
    map.tiles[i] = code
    return true
  }
  const start: Needs = { spans: {}, coast: null }
  for (const [k, rule] of biome.rules.entries()) {
    if (tileCodeOf(rule.material) !== code) continue
    let needs: Needs | null = start
    for (const cond of rule.when) needs = needs && holding(needs, cond, map)
    const kept = needs && keepFailing(needs, biome.rules.slice(0, k), map)
    if (!kept) continue
    const was = { channels: Object.fromEntries(Object.keys(kept.spans).map((f) => [f, map.channels[f][i]])), coast: map.categories.coast?.[i] }
    for (const [field, span] of Object.entries(kept.spans)) map.channels[field][i] = nearestIn(span, map.channels[field][i])
    if (kept.coast && map.categories.coast && !kept.coast.includes(map.categories.coast[i])) map.categories.coast[i] = kept.coast[0]
    if (biomeTileAt(id, map.biome.main[i], { map }, i) === code) {
      map.tiles[i] = code
      return true
    }
    for (const [field, v] of Object.entries(was.channels)) map.channels[field][i] = v
    if (was.coast !== undefined && map.categories.coast) map.categories.coast[i] = was.coast
  }
  return false
}
