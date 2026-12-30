/**
 * A world's own maps: any number of copies of one Map Studio map, each its own:
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-world-maps.ts`.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import type { MapData, MapLayerData } from '../src/shared/maps'
import { emptyHome } from './support/releasedWorld'
import { addMap } from './support/addMap'

const { maps, worlds } = await emptyHome()
await import('../src/shared/game/components')
const { completeMapLayer, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { changeLayer, mapObjects, newObject, withChildren } = await import('../src/shared/maps')
const { outlineEdit } = await import('../src/shared/mapLayers')
const { addWorldMap, leadingTo, mapsBrought, refreshWorldMap, removeWorldMap } = await import('../src/engine/worlds/worldMaps')
const { worldPacking } = await import('../src/engine/portability/kindPackers')
const { engineWork } = await import('../src/engine/util/work')

const door = (name: string, map: string) => ({ ...newObject(name, 'door.png', { w: 32, h: 32 }, { x: 64, y: 64 }), id: name.toLowerCase(), comps: [{ type: 'world.changeMap', map }] })
function made(name: string, doors: ReturnType<typeof door>[] = []): MapData {
  const ground = completeMapLayer('Ground', 8, 8)
  return maps.create(name, { tile: { w: 32, h: 32 }, layers: [withChildren(ground, [...ground.layers, ...doors]) as MapLayerData] })
}
const editTemplate = (id: string, change: (map: MapData) => MapData) => {
  const outline = maps.outline(id)!
  maps.saveParts(outlineEdit(outline, change(outline.map)))
}
const editCopy = (world: string, map: string, change: (map: MapData) => MapData) => {
  const outline = worlds.mapOutline(world, map)!
  worlds.saveMapParts(world, outline.use, outlineEdit({ map: outline.use.instance, layers: outline.layers }, change(outline.use.instance)))
}
const withPoint = (id: string) => (map: MapData): MapData => ({
  ...map,
  layers: changeLayer(map.layers, mapSpaces(map)[0].id, (l) => ({ ...(l as MapLayerData), spawnPoints: [...((l as MapLayerData).spawnPoints ?? []), { id, label: id, at: { x: 8, y: 8 } }] }))
})
const points = (map: MapData) => (mapSpaces(map)[0].spawnPoints ?? []).map((p) => p.id)
const use = (world: string, map: string) => worlds.outlineUse(world, map)!
const leads = (world: string, map: string) => mapObjects(use(world, map).instance.layers).map((o) => o.comps![0].map)

const house = made('Small House')

test('one map can be added twice, and each copy is edited, named and brought up to date alone', async () => {
  const world = worlds.create('Street').id
  const one = await addMap(world, house.id)
  const two = await addMap(world, house.id)
  assert.deepEqual([one, two], ['small_house', 'small_house_2'])
  assert.deepEqual(worlds.outlineUses(world).map((u) => [u.template, u.instance.id, u.instance.name]), [[house.id, one, 'Small House'], [house.id, two, 'Small House 2']])

  editCopy(world, two, withPoint('mine'))
  assert.deepEqual([points(use(world, one).instance), points(use(world, two).instance)], [[], ['mine']])
  worlds.renameMap(world, two, 'The Baker')
  editTemplate(house.id, withPoint('hall'))
  await refreshWorldMap(world, two, false)
  assert.deepEqual([points(use(world, one).instance), points(use(world, two).instance).sort()], [[], ['hall', 'mine']])
  assert.deepEqual([use(world, two).instance.name, use(world, two).instance.id, use(world, two).template], ['The Baker', two, house.id], 'its name and ids are its own')
  await refreshWorldMap(world, two, true)
  assert.deepEqual([points(use(world, two).instance), use(world, two).instance.name], [['hall'], 'The Baker'])
  assert.deepEqual(worlds.usingMap(house.id).map((w) => w.id), [world])
})

test('a town brings its houses, round in a loop, each led to by its own copy', async () => {
  const cellar = made('Cellar')
  const inn = made('Inn', [door('Stairs', cellar.id)])
  const town = made('Town', [door('Inn door', inn.id)])
  editTemplate(cellar.id, (map) => ({ ...map, layers: [withChildren(map.layers[0], [...(map.layers[0] as MapLayerData).layers, door('Tunnel', town.id)])] }))
  assert.deepEqual(mapsBrought(town.id).map((m) => m.id), ['town', 'inn', 'cellar'])

  const world = worlds.create('Vale').id
  assert.equal(await addMap(world, town.id), 'town')
  assert.equal(await addMap(world, town.id), 'town_2')
  assert.deepEqual(worlds.outlineUses(world).map((u) => u.map), ['town', 'inn', 'cellar', 'town_2', 'inn_2', 'cellar_2'])
  assert.deepEqual([leads(world, 'town_2'), leads(world, 'inn_2'), leads(world, 'cellar_2')], [['inn_2'], ['cellar_2'], ['town_2']])

  // Following its template leaves where its doors lead alone, and brings a map it newly leads to.
  const shop = made('Shop')
  editTemplate(town.id, (map) => ({ ...withPoint('square')(map), layers: withPoint('square')(map).layers.map((l) => withChildren(l, [...(l as MapLayerData).layers, door('Shop door', shop.id)])) }))
  await refreshWorldMap(world, 'town_2', false)
  assert.deepEqual([leads(world, 'town_2'), points(use(world, 'town_2').instance)], [['inn_2', 'shop'], ['square']])
  assert.deepEqual(leads(world, 'town'), ['inn'], 'the other town is left alone')

  // Removing one says what led to it, and that then leads nowhere, also after an update.
  assert.deepEqual(leadingTo(world, 'inn_2'), [{ map: 'town_2', mapName: 'Town 2', name: 'Inn door' }])
  removeWorldMap(world, 'inn_2')
  assert.deepEqual([leads(world, 'town_2'), leads(world, 'town')], [['', 'shop'], ['inn']])
  assert.ok(maps.outline(inn.id), 'the map in Map Studio stays')
  await refreshWorldMap(world, 'town_2', true)
  assert.deepEqual(leads(world, 'town_2'), ['', 'shop'])
  assert.ok(!worlds.outlineUses(world).some((u) => u.map === 'inn_2'))
})

test("a world's own map has its own address, saying what it was made from and where it leads", async () => {
  await import('../src/engine/worlds/mapPart')
  const { worldPartInside, worldPartOf, worldPartCategoryChildren } = await import('../src/engine/worlds/parts')
  const listed = worldPartCategoryChildren('vale').filter((c) => c.id.startsWith('vale/world_map/')).map((c) => [c.id, c.title])
  assert.deepEqual(listed[0], ['vale/world_map/town', 'Town'])
  assert.equal(listed.length, worlds.outlineUses('vale').length)
  const { part, world, key } = worldPartOf('vale/world_map/cellar_2')!
  const card = part.card(world, key)
  assert.match(card, /made from: @map:cellar/)
  assert.match(card, /leads to: @world:vale\/world_map\/town_2/)
  assert.deepEqual(worldPartInside('vale/world_map/cellar_2').map((c) => c.id), ['cellar_2/tunnel/vale'])
  assert.equal(part.resolve!('vale', ['Cellar 2']), 'world_map/cellar_2')
})

test('stopping half way adds nothing and leaves no files', async () => {
  const world = worlds.create('Stopped').id
  const stop = engineWork.listen((items) => {
    const item = items.find((i) => i.label === 'Adding Town' && i.state === 'running' && i.done === 1)
    if (item) engineWork.cancel(item.id)
  })
  assert.equal(await addWorldMap(world, 'town'), null)
  stop()
  assert.deepEqual(worlds.outlineUses(world), [])
  assert.deepEqual(fs.readdirSync(path.join(worlds.folder(world), 'maps')), [])
  assert.equal(await addMap(world, 'town'), 'town', 'its id is free again')
})

test('a world carried elsewhere keeps its copies apart and brings each map it was made from once', async () => {
  const world = worlds.create('Carried').id
  await addMap(world, house.id)
  await addMap(world, house.id)
  editCopy(world, 'small_house_2', withPoint('mine'))
  worlds.setLaunch(world, { startingMap: 'small_house_2' })
  worlds.setMainMap(world, 'small_house_2')
  const packing = worldPacking()
  assert.deepEqual(packing.uses!(world).filter((r) => r.kind === 'map'), [{ kind: 'map', id: house.id }])
  const files = packing.files!(world)!
  const landed = packing.unpack(JSON.parse(JSON.stringify(packing.pack(world))), { replace: null, parent: null, entry: (id, kind) => (kind === 'map' && id === house.id ? 'small_house_9' : id), files: (name) => files.read(name) })
  assert.deepEqual(worlds.outlineUses(landed).map((u) => [u.map, u.template, points(u.instance).includes('mine')]), [['small_house', 'small_house_9', false], ['small_house_2', 'small_house_9', true]])
  assert.equal(worlds.meta(landed).launch?.startingMap, 'small_house_2')
  assert.equal(worlds.meta(landed).mainMap, 'small_house_2')
})

test('a world from before its maps had their own ids is asked for, then remembers what they were made from', async () => {
  const { pendingConversions, runConversions } = await import('../src/engine/conversions')
  const world = worlds.create('Before').id
  await addMap(world, house.id)
  const file = worlds.usesFile(world)
  const now = JSON.parse(fs.readFileSync(file, 'utf8'))
  const { template: _none, ...before } = now.maps[0]
  fs.writeFileSync(file, JSON.stringify({ ...now, maps: [before] }))
  assert.throws(() => worlds.outlineUses(world), /data conversion/)
  assert.deepEqual(pendingConversions().map((p) => [p.id, p.affects]), [['released-worlds-v1', ['Before: which map its map was made from']]])
  await runConversions(['released-worlds-v1'])
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), now)
})
