import fs from 'node:fs'
import path from 'node:path'
import type { MapData, Tileset } from '../../src/shared/maps'
import type { TerrainSource } from '../../src/shared/game/mapTerrain'
import { bundledAtlas, type TilesetMetaFile } from '../../src/engine/maps/bundledAtlas'

/** The bundled tileset's data file. */
export const BUNDLED_SHEET = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'resources', 'maps', 'terrain-map-v7.tileset.json'), 'utf8')) as TilesetMetaFile
const sheet = BUNDLED_SHEET

/** The bundled tileset, as a map holds it. */
export const PALETTE: Tileset = { id: 'bundled', name: sheet.name, image: 'bundled', first: 1, tile: { w: 32, h: 32 }, columns: sheet.columns!, count: sheet.tileCount!, margin: 0, spacing: 0 }

/** The terrain the bundled tileset's data file gives its tiles, grouped as the starter terrain types group them. */
export const TERRAIN: TerrainSource = { atlas: () => bundledAtlas(sheet), terrainType: (id) => ({ id, label: id, group: id }) }

/** A map of `columns` × `rows` 32-pixel tiles, each made of the map generator material `material` names, baked into one complete map with its collision and cells. */
export async function bakedMap(columns: number, rows: number, material: (column: number, row: number) => string): Promise<MapData> {
  await import('../../src/shared/mapGen')
  const { bakeMap } = await import('../../src/shared/mapBake')
  const { resultSource } = await import('../../src/shared/mapGen/generatedSource')
  const { blankMap } = await import('../../src/shared/graphTypes')
  const { mapGenMaterialRegistry } = await import('../../src/shared/extensions/mapGen/materials')
  const value = blankMap(columns, rows, 1)
  for (let i = 0; i < columns * rows; i++) {
    const id = material(i % columns, Math.floor(i / columns))
    const found = mapGenMaterialRegistry.get(id)
    if (!found) throw new Error(`No map generator material "${id}".`)
    value.tiles[i] = found.code
  }
  const draft: MapData = { id: 'baked', name: 'Baked', tile: { w: 32, h: 32 }, tilesets: [PALETTE], layers: [], updatedAt: 0 }
  return (await bakeMap({ map: draft, generated: resultSource({ map: value, anchors: null, terrains: {}, goBetween: true, name: 'Baked' }), label: 'Baked', terrain: TERRAIN, tileset: PALETTE })).map
}
