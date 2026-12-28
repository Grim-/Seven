import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapCell, MapSubdivision } from '../src/shared/game/geography'
import type { MapData, MapLayerData, TileLayerData, WorldMapUse } from '../src/shared/maps'
import type { MapEdit } from '../src/shared/mapLayers'
import { chunkKeyAt, chunkSlot, COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'

const { refreshEdits, refreshTemplate, templateHashes } = await import('../src/engine/worlds/mapTemplate')
const { eachLayer, wholeMapRead } = await import('../src/engine/maps/chunkFiles')
const { completeMapLayer, withMapCells } = await import('../src/shared/mapLayers/completeMap')
const { collisionLayersIn } = await import('../src/shared/mapLayers')
const { withCells } = await import('../src/shared/game/cells/chunks')
const { changeLayer, cleanMap } = await import('../src/shared/maps')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { tileAt } = await import('../src/shared/mapLayers/tileGrid')

const box = (id: string): MapCell => ({ id, domain: 'land', site: { x: 16, y: 16 }, outline: [{ x: 0, y: 0 }, { x: 32, y: 0 }, { x: 32, y: 32 }, { x: 0, y: 32 }], holes: [] })
const cells = (id: string): MapSubdivision => withCells({ version: 3, parameters: { spacing: 32, chunkWidth: C * 32, chunkHeight: C * 32 }, chunks: {} }, [box(id)])
const layerOf = (map: MapData): MapLayerData => collisionLayersIn(map.layers)[0]
const groundOf = (map: MapData): TileLayerData => tileLayersIn(layerOf(map).layers)[0]
const withTile = (map: MapData, gid: number): MapData => ({ ...map, layers: changeLayer(map.layers, groundOf(map).id, () => ({ ...groundOf(map), chunks: { '0,0': Array.from({ length: C * C }, (_, i) => (i === 0 ? gid : 0)) } })) })

const layer = completeMapLayer('M', 1, 1)
const template: MapData = withMapCells({ id: 'm', name: 'M', tile: { w: 32, h: 32 }, tilesets: [], layers: [layer], updatedAt: 0 }, layer.id, cells('a'))
const use = (instance: MapData): WorldMapUse => ({ map: 'm', template: 'm', instance, templateHashes: templateHashes(wholeMapRead(template)), stand: {} })

/** The world's copy `own` as the refresh's edits leave it (one chunk at a time, as saving them does): its chunks, those the edits changed put over them. */
function refreshed(own: MapData, next: { edit: MapEdit; taken: Record<string, string[]> }, given: MapData): MapData {
  const read = wholeMapRead(own)
  const edits = [...refreshEdits(next.edit, next.taken, wholeMapRead(given), 1)]
  const edit = next.edit
  const layers = eachLayer(edit.map.layers, (l, stored) => {
    const id = String(l.id)
    const parts: Record<string, unknown> = {}
    for (const key of read.layers[id]?.chunks ?? []) parts[key] = read.part(id, key)
    for (const [key, part] of edits.flatMap((e) => Object.entries(e.parts[id] ?? {}))) {
      if (part === null) delete parts[key]
      else parts[key] = part
    }
    return stored.join(edit.cells[id] === undefined ? l : { ...l, cells: edit.cells[id] }, parts)
  })
  return cleanMap({ ...edit.map, layers }, 'm')
}

const refresh = (own: MapData, next: MapData) => refreshed(own, refreshTemplate(use(own), wholeMapRead(own), wholeMapRead(next), false), next)

test("a world that changed its map's cells keeps them, and still gets the template's new tiles", () => {
  const own = withMapCells(template, layer.id, cells('b'))
  const next = refresh(own, withTile(template, 7))
  assert.equal(layerOf(next).cells?.chunks['0,0'].cells[0].id, 'b')
  assert.equal(tileAt(groundOf(next), 0, 0), 7)
})

test("a world that kept the template's cells gets the template's new cells", () => {
  const next = refresh(template, withMapCells(template, layer.id, cells('c')))
  assert.equal(layerOf(next).cells?.chunks['0,0'].cells[0].id, 'c')
})

test("a world's own painted tiles stay when the template's change", () => {
  const own = withTile(template, 3)
  const next = refresh(own, withTile(template, 7))
  assert.equal(tileAt(groundOf(next), 0, 0), 3)
})

/** The map with tile `gid` at `column`,`row` and its map layer grown to `area`. */
function grown(map: MapData, area: MapLayerData['area'], column: number, row: number, gid: number): MapData {
  const ground = groundOf(map)
  const key = chunkKeyAt(column, row)
  const part = [...(ground.chunks[key] ?? new Array<number>(C * C).fill(0))]
  part[chunkSlot(column, row)] = gid
  const layers = changeLayer(map.layers, ground.id, () => ({ ...ground, chunks: { ...ground.chunks, [key]: part } }))
  return { ...map, layers: changeLayer(layers, layer.id, (l) => ({ ...(l as MapLayerData), area })) }
}

test('a world and its template grown different ways: an update holds the land of both', () => {
  const own = grown(withTile(template, 3), { column: -200, row: 0, columns: 201, rows: 1 }, -200, 0, 5)
  const given = grown(withTile(template, 7), { column: 0, row: 0, columns: 300, rows: 1 }, 299, 0, 6)
  const next = refresh(own, given)
  assert.deepEqual(layerOf(next).area, { column: -200, row: 0, columns: 500, rows: 1 })
  assert.equal(tileAt(groundOf(next), -200, 0), 5, "the world's new land stays")
  assert.equal(tileAt(groundOf(next), 299, 0), 6, "the template's new land comes")
  assert.equal(tileAt(groundOf(next), 0, 0), 3, 'where both painted, the world wins')
  const clean = refreshed(own, refreshTemplate(use(own), wholeMapRead(own), wholeMapRead(given), true), given)
  assert.deepEqual(layerOf(clean).area, layerOf(given).area, "a clean copy is the template's size")
  assert.equal(tileAt(groundOf(clean), -200, 0), 0)
})

test("a world that only grew its map still gets the template's other changes to that layer", () => {
  const own = grown(template, { column: 0, row: 0, columns: 200, rows: 1 }, 199, 0, 5)
  const given: MapData = { ...template, layers: changeLayer(template.layers, layer.id, (l) => ({ ...l, name: 'Renamed' })) }
  const next = refresh(own, given)
  assert.equal(layerOf(next).name, 'Renamed')
  assert.equal(layerOf(next).area.columns, 200)
})

test('a template cut back lets go of land the world never changed, and keeps what it did and its doors', () => {
  const wide = grown(template, { column: 0, row: 0, columns: 600, rows: 1 }, 599, 0, 4)
  const from = (instance: MapData): WorldMapUse => ({ map: 'm', template: 'm', instance, templateHashes: templateHashes(wholeMapRead(wide)), stand: {} })
  const untouched = refreshed(wide, refreshTemplate(from(wide), wholeMapRead(wide), wholeMapRead(template), false), template)
  assert.equal(layerOf(untouched).area.columns, 1)
  const door = refreshed(wide, refreshTemplate(from(wide), wholeMapRead(wide), wholeMapRead(template), false, () => [{ x: 300 * 32 + 1, y: 1 }]), template)
  assert.equal(layerOf(door).area.columns, 301, 'a door keeps the ground it is on')
  const own = grown(wide, layerOf(wide).area, 400, 0, 9)
  const kept = refreshed(own, refreshTemplate(from(own), wholeMapRead(own), wholeMapRead(template), false), template)
  assert.equal(tileAt(groundOf(kept), 400, 0), 9)
  assert.ok(layerOf(kept).area.columns >= 401)
  assert.equal(tileAt(groundOf(kept), 599, 0), 0)
})

test("a world's own thing in a map stays when its template is made again at another size", async () => {
  const { bakedMap } = await import('./support/bakedMap')
  const small = await bakedMap(16, 16, () => 'grass')
  const big = await bakedMap(200, 16, () => 'grass')
  const land = layerOf(small)
  // The same map layer, generated again bigger.
  const ground = groundOf(small).id
  const again: MapData = { ...small, tilesets: big.tilesets, layers: [{ ...layerOf(big), id: land.id, name: land.name, layers: layerOf(big).layers.map((l) => (l.id === groundOf(big).id ? { ...l, id: ground } : l)) }] }
  const group = { ...groundOf(small), id: 'mine', name: 'Mine', chunks: {} }
  const own: MapData = { ...small, layers: changeLayer(small.layers, land.id, (l) => ({ ...(l as MapLayerData), layers: [...(l as MapLayerData).layers, group] })) }
  const from: WorldMapUse = { map: 'm', template: 'm', instance: own, templateHashes: templateHashes(wholeMapRead(small)), stand: {} }
  const next = refreshed(own, refreshTemplate(from, wholeMapRead(own), wholeMapRead(again), false), again)
  assert.equal(layerOf(next).area.columns, 200)
  assert.ok(layerOf(next).layers.some((l) => l.id === 'mine'), "the world's own layer stays")
  assert.notEqual(tileAt(groundOf(next), 190, 8), 0, 'the new land is there')
})

/** A baseline as worlds kept it before chunks: each field, each listed thing and each complete map's cells, hashed whole. */
function wholeHashes(map: MapData): Record<string, string> {
  const hashes: Record<string, string> = {}
  for (const [field, value] of Object.entries(map)) {
    hashes[field] = hashOf(value)
    if (Array.isArray(value)) for (const item of value) if (item?.id) hashes[field + '/' + item.id] = itemHash(field, item)
  }
  for (const l of collisionLayersIn(map.layers)) hashes['cells/' + l.id] = hashOf(l.cells)
  return hashes
}

const { baselineByChunk } = await import('../src/engine/conversions/defs/worldMapBaselines')
const { hashOf, itemHash } = await import('../src/engine/worlds/mapTemplate')

test('a whole-layer baseline converted by chunk: untouched layers follow the template, changed ones stay', () => {
  const untouched: WorldMapUse = { map: 'm', template: 'm', instance: template,templateHashes: baselineByChunk(wholeHashes(template), wholeMapRead(template)), stand: {} }
  const followed = refreshed(template, refreshTemplate(untouched, wholeMapRead(template), wholeMapRead(withTile(template, 7)), false), withTile(template, 7))
  assert.equal(tileAt(groundOf(followed), 0, 0), 7)
  const own = withTile(template, 3)
  const changed: WorldMapUse = { map: 'm', template: 'm', instance: own, templateHashes: baselineByChunk(wholeHashes(template), wholeMapRead(own)), stand: {} }
  const kept = refreshed(own, refreshTemplate(changed, wholeMapRead(own), wholeMapRead(withTile(template, 7)), false), withTile(template, 7))
  assert.equal(tileAt(groundOf(kept), 0, 0), 3)
})

test('reset takes all of the template', () => {
  const own = withTile(withMapCells(template, layer.id, cells('b')), 3)
  const t = withTile(template, 7)
  const next = refreshed(own, refreshTemplate(use(own), wholeMapRead(own), wholeMapRead(t), true), t)
  assert.equal(tileAt(groundOf(next), 0, 0), 7)
  assert.equal(layerOf(next).cells?.chunks['0,0'].cells[0].id, 'a')
})

test('cells holding none of their chunks are still the map\'s cells (a bake sets them before any chunk is made)', () => {
  const header: MapSubdivision = { version: 3, parameters: { spacing: 32, chunkWidth: C * 32, chunkHeight: C * 32 }, chunks: {} }
  const made = withMapCells(template, layer.id, header)
  assert.deepEqual(layerOf(made).cells, header)
  assert.equal(layerOf(withMapCells(made, layer.id, undefined)).cells, undefined, 'undefined takes them away')
})
