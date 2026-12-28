import type { MapData, MapLayerData, TileLayerData, Tileset } from '../../src/shared/maps'
import type { ChunkRead } from '../../src/shared/game/mapTerrain'
import type { OutlineLayers } from '../../src/shared/mapLayers/heldMap'
import './viteGlob'

const { ANY_ZOOM } = await import('../../src/shared/maps')

const TYPED = ['Uint8Array', 'Uint8ClampedArray', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array'] as const
type Global = Record<string, unknown>

/**
 * The largest array (plain `new Array(n)` / `Array.from({ length })`, or typed) allocated while `work` runs, and what it
 * gave. Throws when one is bigger than `most`: the allocation guard, so a path that makes a grid as big as the map fails.
 */
export async function allocations<T>(most: number, work: () => T | Promise<T>): Promise<{ result: T; largest: number }> {
  const g = globalThis as unknown as Global
  const kept = new Map<string, unknown>()
  let largest = 0
  const seen = (n: unknown) => {
    if (typeof n !== 'number') return
    largest = Math.max(largest, n)
    if (n > most) throw new Error(`An array of ${n} was made; at most ${most} may be.`)
  }
  for (const name of [...TYPED, 'Array'] as const) {
    const real = g[name] as new (...args: unknown[]) => unknown
    kept.set(name, real)
    g[name] = new Proxy(real, {
      construct(target, args, newTarget) {
        seen(args.length === 1 ? args[0] : 0)
        return Reflect.construct(target, args, newTarget === g[name] ? target : newTarget)
      },
      apply(target, self, args) {
        seen(args.length === 1 ? args[0] : 0)
        return Reflect.apply(target, self, args)
      },
      get(target, key, receiver) {
        if (key !== 'from') return Reflect.get(target, key, receiver)
        return (source: { length?: unknown }, ...rest: unknown[]) => {
          seen(source?.length)
          return (target as unknown as { from: (...a: unknown[]) => unknown }).from(source, ...rest)
        }
      }
    })
  }
  try {
    const result = await work()
    return { result, largest }
  } finally {
    for (const [name, real] of kept) g[name] = real
  }
}

const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'ground.png', first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0 }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** A map's chunks kept apart from its outline, counting each chunk read and written (`layer|key`). */
export class CountingChunks {
  readonly reads: string[] = []
  readonly writes: string[] = []
  constructor(readonly parts: Record<string, Record<string, unknown>>) {}

  /** The chunks as a terrain reader reads them. */
  get read(): ChunkRead {
    return { keys: (layer) => Object.keys(this.parts[layer] ?? {}), read: (want) => this.fetch(want) }
  }

  fetch(want: Record<string, string[]>): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {}
    for (const [layer, keys] of Object.entries(want)) {
      out[layer] = {}
      for (const key of keys) {
        this.reads.push(`${layer}|${key}`)
        if (this.parts[layer]?.[key] !== undefined) out[layer][key] = this.parts[layer][key]
      }
    }
    return out
  }

  write(layer: string, key: string, part: unknown): void {
    this.writes.push(`${layer}|${key}`)
    ;(this.parts[layer] ??= {})[key] = part
  }

  /** Each layer's chunk list and versions, as an outline gives them. */
  layers(): OutlineLayers {
    return Object.fromEntries(Object.entries(this.parts).map(([id, chunks]) => [id, { chunks: Object.keys(chunks), versions: Object.fromEntries(Object.keys(chunks).map((k) => [k, '1'])) }]))
  }
}

/**
 * A map `columns` × `rows` tiles big as its store keeps it: an outline with nothing allocated for its size, and its
 * ground chunks (`chunks`: key → the chunk's tiles, row by row) in a counting host.
 */
export function countedMap(columns: number, rows: number, chunks: Record<string, number[]>): { outline: MapData; host: CountingChunks; ground: string } {
  const ground: TileLayerData = { ...base, id: 'ground', name: 'Ground', kind: 'tiles', chunks: {} }
  const land: MapLayerData = { ...base, id: 'land', name: 'Land', kind: 'map', area: { column: 0, row: 0, columns, rows }, layers: [ground], collision: { types: [], chunks: {} } }
  const outline: MapData = { id: 'm', name: 'M', tile: { w: 16, h: 16 }, tilesets: [tileset], layers: [land], updatedAt: 0 }
  return { outline, host: new CountingChunks({ ground: { ...chunks } }), ground: ground.id }
}
