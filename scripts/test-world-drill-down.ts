import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GameDef } from '../src/shared/game/defs'
import type { MapData, MapLayerData, ObjectLayerData, TileLayerData, Tileset } from '../src/shared/maps'
import { chunkedTiles, tileAt } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK } from '../src/shared/mapLayers/chunk'
import type { WorldMapOutline } from '../src/shared/mapLayers'
import type { PlaceEntrance } from '../src/shared/game/geography'
import './support/viteGlob'

const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
const { routeOnHeld } = await import('../src/shared/game/nav')
const { HeldMap, chunkPictureSize, findMapLayerType, FULL_TILE_PIXELS } = await import('../src/shared/mapLayers')
const { ANY_ZOOM, cleanMap, mapBounds, mapPictureIds, withFarPicture } = await import('../src/shared/maps')
const { mapSpace, withMapSpace } = await import('../src/shared/mapLayers/completeMap')
const { INSIDE_SHOWN_PIXELS, insideArea, insideAt, insidesInView, placeInsides } = await import('../src/shared/game/placeInsides')
const { drawTileChunk } = await import('../src/renderer/src/game/map/drawTileChunk')
const { addWorldLayer, changeWorldLayer, cleanWorldLayers, depthLabel, removeWorldLayer, withMapOnLayer, worldLayerJoins, worldLayerOf, worldLayersInOrder } = await import('../src/shared/worldLayers')

const defs: Record<string, GameDef[]> = Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))
const cat = catalogFrom(catalogData(defs))

const TILE = 16
const tileset: Tileset = { id: 'ts', name: 'Ground', image: 'g.png', first: 1, tile: { w: TILE, h: TILE }, columns: 2, count: 2, margin: 0, spacing: 0, collision: { 1: 'never' } }
const base = { visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM }

/** Open ground `columns` by `rows`, with a wall down column `wall` open only at row `gap` (none: no wall). */
function ground(id: string, columns: number, rows: number, wall?: { column: number; gap: number | null }): MapData {
  const tiles = Array.from({ length: columns * rows }, (_, i) => (wall && i % columns === wall.column && Math.floor(i / columns) !== wall.gap ? 2 : 1))
  const tilesLayer: TileLayerData = { ...base, id: id + '-ground', name: 'Ground', kind: 'tiles', chunks: chunkedTiles(columns, rows, tiles) }
  const layer: MapLayerData = { ...base, id: id + '-land', name: 'Land', kind: 'map', area: { column: 0, row: 0, columns, rows }, layers: [tilesLayer], collision: { types: [], chunks: {} } }
  return { id, name: id, tile: { w: TILE, h: TILE }, tilesets: [tileset], layers: [layer], updatedAt: 0 }
}

/** The map as its store keeps it (an outline, and each layer's chunks to be fetched), held a chunk at a time. */
function stored(map: MapData) {
  const parts: Record<string, Record<string, unknown>> = {}
  const outline = (layer: MapLayerData | TileLayerData): MapLayerData | TileLayerData => {
    const { kept, chunks } = findMapLayerType(layer.kind)!.stored!.split(layer as unknown as Record<string, unknown>)
    parts[layer.id] = chunks
    const own = kept as unknown as MapLayerData | TileLayerData
    return own.kind === 'tiles' ? { ...own, chunks: {} } : { ...own, layers: (own as MapLayerData).layers.map((l) => outline(l as TileLayerData)) }
  }
  const layers = map.layers.map((l) => outline(l as MapLayerData))
  const kept = Object.fromEntries(Object.entries(parts).map(([id, chunks]) => [id, { chunks: Object.keys(chunks), versions: Object.fromEntries(Object.keys(chunks).map((k) => [k, '1'])) }]))
  const fetch = (want: Record<string, string[]>) => Object.fromEntries(Object.entries(want).map(([id, keys]) => [id, Object.fromEntries(keys.map((k) => [k, parts[id][k]]))]))
  const held = new HeldMap({ ...map, layers }, kept, async (want) => fetch(want))
  return { held, kept, outline: { ...map, layers }, read: (areas: Parameters<typeof held.needNow>[0]) => held.needNow(areas, fetch) }
}

const gate: ObjectLayerData = { ...base, id: 'gate', name: 'Gate', kind: 'object', image: 'gate.png', size: { w: 64, h: 32 }, scale: 1, rotation: 0, offset: { x: 100, y: 200 } }
const town = ground('town', 40, 20)
const townSpace = mapSpace(town, 'town-land')
const townBox = mapBounds(townSpace)
const coast: MapData = { ...ground('coast', 64, 64), layers: [...ground('coast', 64, 64).layers, gate] }
const door = { id: 'main', label: 'Main gate', approach: { x: 0, y: 24, type: 'interaction_point', action: 'main' }, destination: 'town', destinationLayer: 'town-land', arrival: { x: 16, y: 16 }, returnOffset: { x: 0, y: 32 } }
const entrances: Record<string, PlaceEntrance> = { town: { object: 'gate', collision: '', doors: [door as PlaceEntrance['doors'][number]] } }
const townOutline = { use: { map: 'town', instance: town }, layers: {}, version: '1' } as unknown as WorldMapOutline

test('a place with a map of its own is fitted over its entrance, keeping its shape', () => {
  const [inside] = placeInsides(entrances, coast.layers, [townOutline])
  assert.ok(inside, 'the town has a map inside')
  assert.equal(inside.place, 'town')
  assert.equal(inside.scale, Math.min(64 / townBox.w, 32 / townBox.h))
  assert.equal(inside.box.w, townBox.w * inside.scale)
  assert.equal(inside.box.h, townBox.h * inside.scale)
  assert.equal(inside.box.x + inside.box.w / 2, 100 + 32, 'centred on the gate')
  assert.equal(inside.box.y + inside.box.h / 2, 200 + 16)
  assert.deepEqual(placeInsides(entrances, coast.layers, []), [], 'a place whose door leads to no map stays its picture')
})

test('a place is drawn only once big enough on screen and in view; a click on it lands on the spot inside', () => {
  const [inside] = placeInsides(entrances, coast.layers, [townOutline])
  const far = (INSIDE_SHOWN_PIXELS - 1) / inside.box.w
  const near = INSIDE_SHOWN_PIXELS / inside.box.w
  assert.deepEqual(insidesInView([inside], far, null), [])
  assert.deepEqual(insidesInView([inside], near, null), [inside])
  assert.deepEqual(insidesInView([inside], near, { x: 0, y: 0, w: 50, h: 50 }), [], 'out of view')
  const centre = { x: inside.box.x + inside.box.w / 2, y: inside.box.y + inside.box.h / 2 }
  assert.equal(insideAt([inside], far, centre), null, 'too small to click into')
  const spot = insideAt([inside], near, centre)
  assert.ok(spot)
  assert.deepEqual(spot.at, { x: townBox.w / 2, y: townBox.h / 2 })
  const seen = insideArea(inside, inside.box)
  assert.deepEqual(seen, townBox, 'the whole box sees the whole map layer inside')
})

test('far out a chunk is drawn as one picture of about its size on screen; close up, tile by tile', () => {
  const tile = { w: TILE, h: TILE }
  assert.equal(chunkPictureSize(FULL_TILE_PIXELS / TILE, tile), null)
  const size = chunkPictureSize(1 / TILE, tile)
  assert.ok(size !== null && size >= 32 && (size & (size - 1)) === 0, 'a power of two at least the chunk on screen')
  assert.ok(chunkPictureSize(0.0001, tile)! >= 1, 'never nothing')
})

test('a hand-made far picture is kept with its map layer and counted among its pictures', () => {
  const pictured = withMapSpace(town, withFarPicture(townSpace, 'far.png'))
  assert.deepEqual(mapSpace(cleanMap(pictured, 'town'), 'town-land').farPicture, { image: 'far.png', box: townBox })
  assert.ok(mapPictureIds(mapSpace(pictured, 'town-land')).includes('far.png'))
  assert.equal(withFarPicture(mapSpace(pictured, 'town-land'), null).farPicture, undefined)
})

test('a chunk with no art for its tiles draws nothing and says it is incomplete; with art, every tile', () => {
  const calls: unknown[][] = []
  const g = { drawImage: (...args: unknown[]) => calls.push(args), save() {}, restore() {}, translate() {}, scale() {}, rotate() {} } as unknown as CanvasRenderingContext2D
  const layer = (town.layers[0] as MapLayerData).layers[0] as TileLayerData
  const chunk = { key: '0,0', column: 0, row: 0, columns: 4, rows: 2 }
  const reader = { tile: (l: TileLayerData, c: number, r: number) => tileAt(l, c, r), painted: () => '' }
  const ctx = (image: CanvasImageSource | undefined) => ({ tilesets: town.tilesets, tile: town.tile, image: () => image, reader }) as never
  assert.equal(drawTileChunk(g, layer, chunk, ctx(undefined)), false)
  assert.equal(calls.length, 0)
  assert.equal(drawTileChunk(g, layer, chunk, ctx({} as CanvasImageSource)), true)
  assert.equal(calls.length, 8)
})

test('chunks drawn as pictures are let go, those pinned or wanted whole stay, and a refresh says which chunks changed', async () => {
  const { held, kept, outline } = stored(ground('big', 4 * COLLISION_CHUNK, 2 * COLLISION_CHUNK))
  const view = [{ space: 'big-land', column: 0, row: 0, columns: 4 * COLLISION_CHUNK, rows: 2 * COLLISION_CHUNK }]
  await held.need(view)
  const skip = (layer: string) => layer === 'big-ground'
  held.keep(view, skip)
  assert.equal(held.holds('big-ground', '0,0'), false, 'a tile chunk drawn as a picture is let go')
  assert.equal(held.holds('big-land', '0,0'), true, 'its collision chunk stays')
  await held.need(view)
  held.keep([], undefined, [{ space: 'big-land', column: 0, row: 0, columns: 1, rows: 1 }])
  assert.equal(held.holds('big-ground', '0,0'), true, 'an area wanted whole keeps every layer')
  assert.equal(held.holds('big-ground', '1,0'), false)
  const told: Record<string, string[]>[] = []
  held.listenRefresh((_areas, chunks) => told.push(chunks))
  held.refresh(outline, { ...kept, 'big-ground': { ...kept['big-ground'], versions: { ...kept['big-ground'].versions, '0,0': '2' } } })
  assert.deepEqual(told, [{ 'big-ground': ['0,0'] }])
})

test('world layers stack by depth, keep each map on one layer, and are joined by place doors with the visit as the way back', () => {
  let layers = addWorldLayer([], 'Overworld', 0)
  layers = addWorldLayer(layers, 'Underdark', -1)
  layers = addWorldLayer(layers, 'Sky Isles', 2)
  layers = addWorldLayer(layers, 'Underdark', -1)
  assert.deepEqual(layers.map((l) => l.id), ['overworld', 'underdark', 'sky_isles', 'underdark_2'], 'every layer gets its own id')
  layers = removeWorldLayer(layers, 'underdark_2')
  assert.deepEqual(worldLayersInOrder(layers).map((l) => l.id), ['sky_isles', 'overworld', 'underdark'], 'top first')
  assert.deepEqual([depthLabel(0), depthLabel(-1), depthLabel(2)], ['ground', '1 below', '2 above'])
  layers = withMapOnLayer(withMapOnLayer(layers, 'coast', 'overworld'), 'town', 'underdark')
  layers = withMapOnLayer(layers, 'town', 'overworld')
  assert.equal(worldLayerOf(layers, 'town')?.id, 'overworld', 'moving a map takes it off its old layer')
  layers = withMapOnLayer(layers, 'town', 'underdark')
  assert.deepEqual(cleanWorldLayers({ maps: [], worldLayers: layers }), layers, 'read back as saved')
  assert.throws(() => cleanWorldLayers({ worldLayers: [{ id: 'a', name: 'A', depth: 0, maps: ['m'] }, { id: 'b', name: 'B', depth: 1, maps: ['m'] }] }), /on world layers a and b/)
  assert.throws(() => cleanWorldLayers({ worldLayers: [{ id: 'a', name: 'A', depth: 0.5, maps: [] }] }), /whole-number depth/)
  assert.throws(() => withMapOnLayer(layers, 'town', 'nowhere'), /no world layer/)
  assert.equal(changeWorldLayer(layers, 'underdark', { depth: -3 }).find((l) => l.id === 'underdark')?.depth, -3)
  const coastUse = { map: 'coast', template: 'coast', instance: coast, entrances, stand: {} }
  const townUse = { map: 'town', template: 'town', instance: town, stand: {} }
  const [join] = worldLayerJoins(layers, [coastUse, townUse])
  assert.deepEqual(join, { place: 'town', door: 'main', label: 'Main gate', fromMap: 'coast', toMap: 'town', from: 'overworld', to: 'underdark' })
  assert.deepEqual(worldLayerJoins(withMapOnLayer(layers, 'town', 'overworld'), [coastUse, townUse]), [], 'a door within one layer joins nothing')
})

test('a held map routes to an entrance through a gap it reads a row at a time, lets everything go after, and says when no route reaches it', () => {
  const look = stored(ground('walled', 160, 96, { column: 80, gap: 90 }))
  const path = routeOnHeld(look, cat, {}, undefined, 'walled-land', { x: 8, y: 8 }, { x: 150 * TILE + 8, y: 8 })
  assert.ok(path, 'a way round through the gap')
  assert.ok(path.some((p) => p.y > 80 * TILE))
  assert.equal(look.held.holds('walled-ground', '0,0'), false, 'nothing stays held after')
  const shut = stored(ground('shut', 160, 96, { column: 80, gap: null }))
  assert.equal(routeOnHeld(shut, cat, {}, undefined, 'shut-land', { x: 8, y: 8 }, { x: 150 * TILE + 8, y: 8 }), null, 'no route: it says so')
})

test('a held map reports the chunks a route reads, learning the roads and then the road ahead', async () => {
  const { WorkTracker } = await import('../src/shared/work')
  const work = new WorkTracker({ prefix: 't-', failed: () => undefined, later: () => undefined })
  const look = stored(ground('walled', 160, 96, { column: 80, gap: 90 }))
  const path = work.runNow({ label: 'Finding the way', area: 'play', unit: 'chunks' }, (handle) => routeOnHeld(look, cat, {}, undefined, 'walled-land', { x: 8, y: 8 }, { x: 150 * TILE + 8, y: 8 }, handle))
  assert.ok(path)
  const [item] = work.list()
  assert.equal(item.state, 'done')
  assert.ok((item.total ?? 0) > 0)
  assert.equal(item.done, item.total, 'every chunk it counted was read')
  assert.equal(item.phase, 'Reading the road ahead')
})
