import { WANG_TERRAIN_COLORS, resolveMaterialTiles } from 'agent_map_gen'
import type { MapValue } from '../graphTypes'
import { blockingTileCodes, mapGenMaterialRegistry, materialTerrains } from '../extensions/mapGen/materials'
import { ANY_ZOOM, type CreatureSpawner, type MapData, type TileLayerData, type Tileset } from '../maps'
import type { MapGraph } from '../mapGraphs'
import type { MapGraphResult } from './nodes/result'
import { regionCentroids } from './nodes/io'

const CELL = 32

/** The bundled terrain tileset every generated map paints with (`maps.ensureDefaultTileset`). */
export interface BundledTileset {
  name: string
  asset: { id: string }
  tile: Tileset['tile']
  columns: number
  count: number
  margin: number
  spacing: number
  bleedInset?: number
  wangAssetId?: string
  resolver?: string
}

/** The map's own copy of the bundled tileset, made when it has none. */
export function terrainTilesetFor(map: MapData, bundled: BundledTileset | null): Tileset | undefined {
  if (!bundled) return undefined
  return (
    map.tilesets.find((t) => t.image === bundled.asset.id || t.name === bundled.name) ?? {
      id: crypto.randomUUID(),
      name: bundled.name,
      image: bundled.asset.id,
      first: 1,
      tile: bundled.tile,
      columns: bundled.columns,
      count: bundled.count,
      margin: bundled.margin,
      spacing: bundled.spacing,
      ...(bundled.bleedInset ? { bleedInset: bundled.bleedInset } : {}),
      ...(bundled.wangAssetId ? { wangAssetId: bundled.wangAssetId } : {}),
      ...(bundled.resolver ? { resolver: bundled.resolver } : {})
    }
  )
}

/** A graph's Map as ground and collision tiles of the bundled tileset (materials → Wang terrains). */
export function graphResultTiles(out: MapGraphResult) {
  const materials = mapGenMaterialRegistry.list()
  return resolveMaterialTiles(out.map, {
    firstGid: 1,
    terrainOf: materialTerrains(materials, WANG_TERRAIN_COLORS, out.terrains),
    blocking: blockingTileCodes(materials)
  })
}

/** Spawner markers at a graph's landmarks (each distinct non-zero region ID in `anchors`). */
export function anchorSpawners(out: MapGraphResult): CreatureSpawner[] {
  if (!out.anchors) return []
  return regionCentroids(out.anchors).map((p) => ({
    id: crypto.randomUUID(),
    name: `Landmark ${p.id}`,
    monsterId: '',
    at: {
      x: Math.round(p.x * CELL + CELL / 2),
      y: Math.round(p.y * CELL + CELL / 2)
    },
    count: 1,
    radius: 96,
    disposition: 'hostile',
    spawnWhen: 'map_load',
    resetWhen: 'never'
  }))
}

export interface GeneratedWrite {
  /** Names the layers: `<label> Ground` / `<label> Collision`. */
  label: string
  map: MapValue
  tiles: { groundTiles: number[]; collisionTiles: number[] }
  tileset?: Tileset
  spawners?: CreatureSpawner[]
  generator?: MapGraph
  /** Overwrite this map's layers of the same names instead of adding new ones on top. */
  replace?: boolean
}

/** The map with a generated Map painted on: its ground and collision layers, tileset, size, spawners and the graph it came from. */
export function writeGeneratedMap(draft: MapData, w: GeneratedWrite): { map: MapData; groundId: string } {
  const { width, height } = w.map
  const layer = (suffix: string, tiles: number[], visible: boolean, opacity: number): TileLayerData => {
    const name = `${w.label} ${suffix}`
    const old = w.replace ? draft.layers.find((l): l is TileLayerData => l.kind === 'tiles' && l.name === name) : undefined
    return { id: old?.id ?? crypto.randomUUID(), kind: 'tiles', name, visible: old?.visible ?? visible, opacity: old?.opacity ?? opacity, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM, columns: width, rows: height, tiles }
  }
  const ground = layer('Ground', w.tiles.groundTiles, true, 1)
  const collision = layer('Collision', w.tiles.collisionTiles, false, 0.5)
  const replaced = new Set([ground.id, collision.id])
  const rest = draft.layers.filter((l) => !replaced.has(l.id) && !(l.kind === 'tiles' && l.name.startsWith('Tile Layer') && l.tiles.every((t) => t === 0)))
  const tileset = w.tileset
  return {
    groundId: ground.id,
    map: {
      ...draft,
      size: { w: width * CELL, h: height * CELL },
      tile: { w: CELL, h: CELL },
      tilesets: tileset && !draft.tilesets.some((t) => t.id === tileset.id) ? [...draft.tilesets, tileset] : draft.tilesets,
      layers: [ground, collision, ...rest],
      spawners: [...(draft.spawners ?? []), ...(w.spawners ?? [])],
      ...(w.generator ? { generator: w.generator } : {})
    }
  }
}
