import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUNDLED_SHEET } from './support/bakedMap'

await import('../src/shared/mapGen')
const { graphResultTiles } = await import('../src/shared/mapGen/writeMap')
const { blankMap } = await import('../src/shared/graphTypes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')

const code = (id: string) => mapGenMaterialRegistry.get(id)!.code
const { bundledAtlas } = await import('../src/engine/maps/bundledAtlas')
const sheet = bundledAtlas(BUNDLED_SHEET)

/** A 12×12 map, `left` on the west half and `right` on the east. */
function halves(left: string, right: string, goBetween: boolean) {
  const map = blankMap(12, 12, 1)
  for (let i = 0; i < 144; i++) map.tiles[i] = i % 12 < 6 ? code(left) : code(right)
  return graphResultTiles({ map, anchors: null, terrains: {}, goBetween, name: 'Test' }, sheet)
}

test('grass beside rock has no blend; a go-between drawn between them leaves none', () => {
  const raw = halves('grass', 'rock', false)
  assert.ok(raw.unblended.length > 0)
  assert.ok(raw.unblended.every((m) => [m.a, m.b].sort().join('+') === 'Grass+Rock_Gray'))
  const bridged = halves('grass', 'rock', true)
  assert.deepEqual(bridged.unblended, [])
  assert.notDeepEqual(bridged.groundTiles, raw.groundTiles)
})

test('the go-between changes only what is drawn: walking stays as the materials say', () => {
  assert.deepEqual(halves('grass', 'rock', true).collisionTiles, halves('grass', 'rock', false).collisionTiles)
  assert.deepEqual(halves('sand', 'sea_water', true).collisionTiles, halves('sand', 'sea_water', false).collisionTiles)
})

test('terrains the tileset already blends are drawn as before', () => {
  assert.deepEqual(halves('sand', 'sea_water', true).groundTiles, halves('sand', 'sea_water', false).groundTiles)
  assert.deepEqual(halves('sand', 'sea_water', true).unblended, [])
})

test('the same map gives the same go-between every time', () => {
  assert.deepEqual(halves('grass', 'rock', true).groundTiles, halves('grass', 'rock', true).groundTiles)
})

test('a terrain the tileset blends with nothing is listed where it meets others', () => {
  const sunlit = halves('sunlit_grass', 'grass', true)
  assert.ok(sunlit.unblended.length > 0)
  assert.ok(sunlit.unblended.every((m) => [m.a, m.b].includes('Grass_Light')))
})

test('the bundled tileset links every material but Empty to one of its terrains', () => {
  const terrains = new Set(sheet.blend!.terrains.map((t) => t.name))
  for (const m of mapGenMaterialRegistry.list()) {
    if (!m.code) continue
    assert.ok(terrains.has(sheet.materialTerrains![m.id]), `${m.id} has no terrain in the bundled sheet`)
  }
})

test('a material the tileset does not link is listed, and the map is still drawn; a graph pick links it', () => {
  const map = blankMap(4, 4, 1)
  map.tiles.fill(code('grass'))
  const bare = graphResultTiles({ map, anchors: null, terrains: {}, goBetween: true, name: 'Test' }, { ...sheet, materialTerrains: {} })
  assert.deepEqual(bare.unlinked.map((m) => m.id), ['grass'])
  assert.equal(bare.groundTiles.length, 16)
  const picked = graphResultTiles({ map, anchors: null, terrains: { grass: 'Grass' }, goBetween: true, name: 'Test' }, { ...sheet, materialTerrains: {} })
  assert.deepEqual(picked.unlinked, [])
})

test('terrain icons (the swatch row) are never drawn as ground', () => {
  const icons = new Set(sheet.blend!.terrains.flatMap((t) => (t.icon === undefined ? [] : [t.icon + 1])))
  for (const [a, b] of [['grass', 'rock'], ['sand', 'sea_water'], ['snow', 'dirt']] as const) {
    for (const gid of halves(a, b, true).groundTiles) assert.ok(!icons.has(gid), `icon tile ${gid - 1} drawn`)
  }
})

test("a map is drawn with its own picture's blend data, not the bundled sheet's", () => {
  const map = blankMap(4, 4, 1)
  map.tiles.fill(code('grass'))
  const own = { ...sheet, materialTerrains: { grass: 'Meadow' }, blend: { terrains: [{ name: 'Meadow' }], corners: { 7: [0, 0, 0, 0] as [number, number, number, number] } } }
  const drawn = graphResultTiles({ map, anchors: null, terrains: {}, goBetween: true, name: 'Test' }, own)
  assert.deepEqual([...new Set(drawn.groundTiles)], [8])
})

test('plain ground: a picture with terrains but no blend tiles draws each terrain with its icon', () => {
  const map = blankMap(4, 4, 1)
  for (let i = 0; i < 16; i++) map.tiles[i] = i % 4 < 2 ? code('grass') : code('rock')
  const plain = { ...sheet, materialTerrains: { grass: 'G', rock: 'R' }, blend: { terrains: [{ name: 'G', icon: 3 }, { name: 'R', icon: 9 }], corners: {} } }
  const drawn = graphResultTiles({ map, anchors: null, terrains: {}, goBetween: true, name: 'Test' }, plain)
  assert.deepEqual([...new Set(drawn.groundTiles)].sort((a, b) => a - b), [4, 10])
})

test('a picture with no blend data draws nothing and lists every material it uses', () => {
  const map = blankMap(4, 4, 1)
  map.tiles.fill(code('grass'))
  const { blend: _, ...bare } = sheet
  const drawn = graphResultTiles({ map, anchors: null, terrains: {}, goBetween: true, name: 'Test' }, bare)
  assert.deepEqual([...new Set(drawn.groundTiles)], [0])
  assert.deepEqual(drawn.unlinked.map((m) => m.id), ['grass'])
})
