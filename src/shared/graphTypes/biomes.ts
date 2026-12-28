import { biomeOfCode, mapGenMaterialRegistry, type MapGenBiomeCondition, type MapGenBiomeDef } from '../extensions/mapGen/materials'
import { COAST_CLASS, cloneMap } from './map'
import { compAt, type Comp, type MapValue } from './values'

/** The code of the material with this id (0 = Empty when unknown). */
export const tileCodeOf = (id: string): number => mapGenMaterialRegistry.get(id)?.code ?? 0

/** A Biome's main Tile: the rule that holds everywhere, else its last rule. */
export function biomeMainTile(biome: MapGenBiomeDef | undefined): number {
  if (!biome) return 0
  const always = biome.rules.find((r) => r.when.length === 0) ?? biome.rules[biome.rules.length - 1]
  return always ? tileCodeOf(always.material) : 0
}

/** Cell values a Biome's rules read: the map's channels and classes, with some channels replaced. */
export interface BiomeCellReader {
  map: MapValue | null
  /** Channel → its value at the cell, read instead of the map's own (a ramped Float). */
  overrides?: Record<string, number>
}

function holds(cond: MapGenBiomeCondition, reader: BiomeCellReader, i: number): boolean {
  if ('band' in cond) return (reader.map?.categories.coast?.[i] ?? 0) === COAST_CLASS[cond.band]
  const v = reader.overrides?.[cond.field] ?? reader.map?.channels[cond.field]?.[i]
  if (v === undefined) return false
  if (cond.gt !== undefined && !(v > cond.gt)) return false
  if (cond.gte !== undefined && !(v >= cond.gte)) return false
  if (cond.lt !== undefined && !(v < cond.lt)) return false
  if (cond.lte !== undefined && !(v <= cond.lte)) return false
  return true
}

/** A Biome's rules with the Tile code each gives, looked up once for a whole map. */
type BiomeTiles = readonly { when: readonly MapGenBiomeCondition[]; code: number }[]

/** The rules of the Biome with this code; none for code 0 (a Tile made a Biome, or None) or an unknown one. */
function biomeTiles(id: number): BiomeTiles {
  const biome = id ? biomeOfCode(id) : undefined
  return !biome || biome.code === 0 ? [] : biome.rules.map((r) => ({ when: r.when, code: tileCodeOf(r.material) }))
}

/** The Tile code of the first rule whose conditions all hold at cell `i`, else `main`. */
function tileByRules(rules: BiomeTiles, main: number, reader: BiomeCellReader, i: number): number {
  for (const rule of rules) if (rule.when.every((c) => holds(c, reader, i))) return rule.code
  return main
}

/**
 * The Tile code a Biome gives at cell `i`: its first rule whose conditions all hold there. A Biome of
 * code 0 (a Tile made a Biome, or None) is its main Tile everywhere.
 */
export function biomeTileAt(id: number, main: number, reader: BiomeCellReader, i: number): number {
  return tileByRules(biomeTiles(id), main, reader, i)
}

/**
 * The map with every cell's Tile worked out again from its Biome and channels (a constant Biome keeps
 * its one Tile). Whole-map math and channel writes end with this.
 */
export function rederiveTiles(map: MapValue): MapValue {
  const out = cloneMap(map)
  const reader = { map: out }
  const known = new Map<number, BiomeTiles>()
  for (let i = 0; i < out.tiles.length; i++) {
    const id = out.biome.id[i]
    let rules = known.get(id)
    if (!rules) known.set(id, (rules = biomeTiles(id)))
    out.tiles[i] = tileByRules(rules, out.biome.main[i], reader, i)
  }
  return out
}

/** The Biome on a wire at cell `i` of a `width`-wide grid: the codes a cell stores. */
export const biomeCodesAt = (biome: { id: Comp; main: Comp }, i: number, width: number) => ({
  id: Math.round(compAt(biome.id, i, width)),
  main: Math.round(compAt(biome.main, i, width))
})

/**
 * The map with `biome` given to every cell where `where(i)` holds, and its Tiles worked out again:
 * how a node that makes or carves a shape binds that shape's identity.
 */
export function bindBiome(map: MapValue, biome: { id: Comp; main: Comp }, where: (i: number) => boolean = () => true): MapValue {
  const out = cloneMap(map)
  for (let i = 0; i < out.tiles.length; i++) {
    if (!where(i)) continue
    const codes = biomeCodesAt(biome, i, out.width)
    out.biome.id[i] = codes.id
    out.biome.main[i] = codes.main
  }
  return rederiveTiles(out)
}
