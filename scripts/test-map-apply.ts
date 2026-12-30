/**
 * Making a map from a recipe, making it bigger, and working on its map layers, against a real store in a temp folder:
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-map-apply.ts`.
 */
import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-apply-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { maps } = await import('../src/engine/maps/store')
const { applyGraph, undoChange } = await import('../src/engine/mapGraphs/applyGraph')
const { wholeEdit, wholeOf } = await import('./support/storedMaps')
const { completeMapLayer, changeMapSpace, mapSpaces, withNewSpace, withTilesEdited } = await import('../src/shared/mapLayers/completeMap')
const { REACH_AREA } = await import('../src/shared/mapLayers/area')
const { tileNumber } = await import('../src/shared/mapLayers/chunk')
const { TileWriter, tileAt } = await import('../src/shared/mapLayers/tileGrid')
const { mapRecipeRegistry } = await import('../src/shared/mapGen')
const { graphAtSize } = await import('../src/shared/mapGen/nodes/graph')
const { storedMadeSize } = await import('../src/shared/mapGen/storedMap')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')

type MapData = import('../src/shared/maps').MapData
type MapGraph = import('../src/shared/mapGraphs').MapGraph

after(() => fs.rmSync(home, { recursive: true, force: true }))

const recipe = (id: string, side: number): MapGraph => {
  const found = mapRecipeRegistry.list().find((r) => r.id === id)
  assert.ok(found, `there is a recipe ${id}`)
  return { ...graphAtSize(found.graph, { width: side, height: side }), seed: 'journey' }
}
const LAND = 'builtin:overworld:stamped'
const CHANGE = 'builtin:mutate:cold-front'

/** A map as Make Map makes it: one empty map layer the recipe's size, then the recipe applied. */
async function makeMap(graph: MapGraph) {
  const layer = completeMapLayer(graph.name, graph.width, graph.height)
  const map = maps.create(graph.name, { tile: { w: 32, h: 32 }, layers: [layer], generator: graph })
  await applyGraph({ target: { kind: 'blueprint', map: map.id }, graph, label: graph.name })
  return { id: map.id, layer: layer.id }
}

const now = (id: string) => wholeOf(maps.read(id)!)
const layerOf = (map: MapData, id: string) => {
  const found = mapSpaces(map).find((l) => l.id === id)
  assert.ok(found, `map layer ${id} is still there`)
  return found
}
const painted = (map: MapData, id: string) =>
  Object.values(tileLayersIn(layerOf(map, id).layers)[0].chunks).reduce((n, chunk) => n + chunk.filter(Boolean).length, 0)
const edit = (id: string, change: (map: MapData) => MapData) => maps.saveParts(wholeEdit(maps.read(id)!, change(now(id))))

test('a map made from a recipe keeps what the recipe made, so recipes that change a map run on it', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 64))
  const made = now(id)
  assert.deepEqual(mapSpaces(made).map((l) => l.id), [layer])
  assert.equal(painted(made, layer), 64 * 64)
  assert.deepEqual(storedMadeSize(layerOf(made, layer).made), { width: 64, height: 64 })
  await applyGraph({ target: { kind: 'blueprint', map: id }, graph: recipe(CHANGE, 64), into: layer, label: 'Cold front' })
  assert.notDeepEqual(tileLayersIn(layerOf(now(id), layer).layers)[0].chunks, tileLayersIn(layerOf(made, layer).layers)[0].chunks, 'the change shows')
})

test('a recipe that changes a map and looks past each cell gives the same map however few chunks go at a time', async () => {
  const { setEngineBakeBatch } = await import('../src/engine/maps/bakeBatch')
  // Its Scorched Coast reaches inland from the water, past the chunk the water is in.
  const spread = recipe('builtin:mutate:water-to-lava', 96)
  assert.ok(spread.nodes.some((n) => n.kind === 'shape_grow'))
  const run = async (batch: number) => {
    setEngineBakeBatch(batch)
    const { id, layer } = await makeMap(recipe(LAND, 96))
    await applyGraph({ target: { kind: 'blueprint', map: id }, graph: spread, into: layer, label: 'Spread' })
    return tileLayersIn(layerOf(now(id), layer).layers)[0].chunks
  }
  assert.deepEqual(await run(1), await run(16))
})

test('applying a much bigger size covers all of the bigger map, and undo gives the small one back', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 40))
  const small = now(id)
  const change = await applyGraph({ target: { kind: 'blueprint', map: id }, graph: recipe(LAND, 200), into: layer, label: 'Bigger' })
  const big = now(id)
  assert.deepEqual(layerOf(big, layer).area, { column: 0, row: 0, columns: 200, rows: 200 })
  assert.equal(painted(big, layer), 200 * 200)
  assert.deepEqual(storedMadeSize(layerOf(big, layer).made), { width: 200, height: 200 })
  assert.equal(big.generator?.width, 200)
  await undoChange({ kind: 'blueprint', map: id }, change.undo)
  assert.deepEqual(now(id).layers, small.layers)
})

test('applying a smaller size leaves nothing past the new edge', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 200))
  await applyGraph({ target: { kind: 'blueprint', map: id }, graph: recipe(LAND, 40), into: layer, label: 'Smaller' })
  const map = now(id)
  assert.equal(painted(map, layer), 40 * 40)
  assert.deepEqual(storedMadeSize(layerOf(map, layer).made), { width: 40, height: 40 })
  assert.ok(maps.read(id)!.layers[layer].chunks.every((key) => key.split(',').every((n) => Number(n) < 2)))
})

/** Paints one tile of a map layer's ground, wherever it is, growing the map to hold it. */
const paint = (id: string, layer: string, column: number, row: number, gid = PAINTED) =>
  edit(id, (map) => {
    const ground = tileLayersIn(layerOf(map, layer).layers)[0]
    return withTilesEdited(map, ground.id, [tileNumber(column, row)], (tiles) => {
      const writer = new TileWriter(tiles, REACH_AREA)
      writer.set(column, row, gid)
      return writer.done(tiles)
    })
  })
const PAINTED = 7
const tileOn = (map: MapData, layer: string, column: number, row: number) => tileAt(tileLayersIn(layerOf(map, layer).layers)[0], column, row)
const cellIds = (map: MapData, layer: string, key: string) => layerOf(map, layer).cells?.chunks[key]?.cells.map((c) => c.id) ?? []

test('applying again keeps ground painted outside the made land, takes what the old land had beyond the new size, and undo brings it back', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 300))
  paint(id, layer, -40, -3)
  paint(id, layer, 10, 320)
  paint(id, layer, 290, 290)
  const before = now(id)
  assert.deepEqual(layerOf(before, layer).area, { column: -40, row: -3, columns: 340, rows: 324 })
  const west = cellIds(before, layer, '-1,-1')
  const target = { kind: 'blueprint', map: id } as const
  const change = await applyGraph({ target, graph: recipe(LAND, 140), into: layer, label: 'Smaller' })
  const after = now(id)
  assert.equal(tileOn(after, layer, -40, -3), PAINTED)
  assert.equal(tileOn(after, layer, 10, 320), PAINTED)
  assert.equal(tileOn(after, layer, 290, 290), 0, 'painted on the old land, it goes with it')
  assert.equal(painted(after, layer), 140 * 140 + 2)
  assert.deepEqual(layerOf(after, layer).area, layerOf(before, layer).area)
  assert.deepEqual(storedMadeSize(layerOf(after, layer).made), { width: 140, height: 140 })
  assert.deepEqual(cellIds(after, layer, '-1,-1'), west, 'the ground outside keeps its cells')
  assert.deepEqual(cellIds(after, layer, '2,2'), [], 'land taken away has no cells')
  assert.ok(cellIds(after, layer, '1,1').length > 0)
  await undoChange(target, change.undo)
  assert.deepEqual(now(id).layers, before.layers)

  await applyGraph({ target, graph: recipe(LAND, 140), into: layer, clear: true, label: 'Apply and clear' })
  const cleared = now(id)
  assert.deepEqual(layerOf(cleared, layer).area, { column: 0, row: 0, columns: 140, rows: 140 })
  assert.equal(painted(cleared, layer), 140 * 140)
})

test('applying the same recipe again changes no tile, so every cell keeps its id', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 150))
  const before = now(id)
  await applyGraph({ target: { kind: 'blueprint', map: id }, graph: recipe(LAND, 150), into: layer, label: 'Again' })
  assert.deepEqual(layerOf(now(id), layer).cells, layerOf(before, layer).cells)
})

test('a change held on the pointer is given the same land as when it is applied: generated, stamped, painted, or some of each', async () => {
  const { findLandUnder, noLandUnder } = await import('../src/shared/mapBake')
  const { givenFrom } = await import('../src/engine/mapGraphs/run')
  const { terrainSource } = await import('../src/engine/maps/terrainSource')
  const { id, layer } = await makeMap(recipe(LAND, 64))
  const target = { kind: 'blueprint', map: id } as const
  await applyGraph({ target, graph: recipe(LAND, 40), into: layer, at: { column: -70, row: -20 }, label: 'Stamp' })
  paint(id, layer, 5, 90, tileOn(now(id), layer, 32, 32))
  const map = now(id)
  const terrain = terrainSource()
  const reader = { atlas: (image: string) => terrain.atlas(image), holdsTile: () => true }
  const { given, area } = givenFrom({ ...target, inside: layer }, recipe(CHANGE, 20))
  const spots = { generated: [10, 10], stamped: [-60, -10], both: [-10, 0], painted: [0, 80], edge: [-80, -30] }
  for (const [name, [column, row]] of Object.entries(spots)) {
    const spot = { map, into: layer, column, row, width: 20, height: 20 }
    assert.equal(noLandUnder(spot), null, name)
    const held = findLandUnder(spot, reader)
    assert.ok(held, name)
    assert.ok(held.area.tiles.some(Boolean), `${name} has land`)
    const applied = await given.read({ column: held.column - area.column, row: held.row - area.row, columns: held.area.width, rows: held.area.height })
    assert.deepEqual({ kind: 'map', map: held.area }, applied, name)
    assert.equal(findLandUnder(spot, { ...reader, holdsTile: () => false }), null, `${name} waits for its tiles`)
  }
  assert.match(noLandUnder({ map, into: layer, column: -200, row: 0, width: 20, height: 20 }) ?? '', /no land there/)
})

test('a stamp goes in whole wherever it is put, the map growing to hold it; a change works on stamped land and is refused off the map', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 64))
  const target = { kind: 'blueprint', map: id } as const
  const before = now(id)
  const change = await applyGraph({ target, graph: recipe(LAND, 40), into: layer, at: { column: -70, row: -20 }, label: 'Stamp' })
  const stamped = now(id)
  assert.deepEqual(layerOf(stamped, layer).area, { column: -70, row: -20, columns: 134, rows: 84 })
  assert.equal(painted(stamped, layer), 64 * 64 + 40 * 40)
  assert.deepEqual(storedMadeSize(layerOf(stamped, layer).made), { width: 64, height: 64 }, 'the made land stays what the recipe made')
  await assert.rejects(applyGraph({ target, graph: recipe(CHANGE, 20), into: layer, at: { column: -200, row: -10 }, label: 'Off' }), /no land there/)
  assert.deepEqual(now(id).layers, stamped.layers)
  await applyGraph({ target, graph: recipe(CHANGE, 20), into: layer, at: { column: -60, row: -10 }, label: 'On the stamp' })
  const chilled = now(id)
  let colder = 0
  for (let row = -20; row < 20; row++)
    for (let column = -70; column < -30; column++) {
      const same = tileOn(chilled, layer, column, row) === tileOn(stamped, layer, column, row)
      const under = column >= -60 && column < -40 && row >= -10 && row < 10
      if (!same) assert.ok(under, `${column},${row} is outside the change`)
      if (!same) colder++
    }
  assert.ok(colder > 0, 'the change shows on the stamp')
  await applyGraph({ target, graph: recipe(CHANGE, 20), into: layer, at: { column: -10, row: 50 }, label: 'Edge' })
  const edged = now(id)
  assert.deepEqual(layerOf(edged, layer).area, layerOf(stamped, layer).area, 'a change never grows the map')
  for (let row = -20; row < 20; row++) assert.equal(tileOn(edged, layer, -50, row), tileOn(chilled, layer, -50, row))
  await applyGraph({ target, graph: recipe(LAND, 64), into: layer, label: 'Back' })
  await undoChange(target, change.undo)
  assert.deepEqual(layerOf(now(id), layer).area, layerOf(before, layer).area)
})

test('a graph run from a board lands as the studio’s Apply does, at the size of the land the map has', async () => {
  const { applyMapGraph } = await import('../src/engine/mapGraphs/applyGraph')
  const { id, layer } = await makeMap(recipe(LAND, 64))
  paint(id, layer, -5, -5)
  const applied = await applyMapGraph(LAND, { kind: 'blueprint', map: id }, { seed: 'board' })
  const map = now(id)
  assert.equal(applied.map, map.name)
  assert.deepEqual(mapSpaces(map).map((l) => l.id), [layer])
  assert.deepEqual(storedMadeSize(layerOf(map, layer).made), { width: 64, height: 64 })
  assert.equal(tileOn(map, layer, -5, -5), PAINTED)
  assert.equal(painted(map, layer), 64 * 64 + 1)
})

test('new cells take the region that covered their spot, new land has none, and undo and redo give each back', async () => {
  const { worlds } = await import('../src/engine/worlds/store')
  const { addMap } = await import('./support/addMap')
  const { MapCells } = await import('../src/shared/game/cells/MapCells')
  const { mapSpace } = await import('../src/shared/mapLayers/completeMap')
  const { regionsStep } = await import('../src/shared/game/cells/useCellSteps')
  const { applyMapGraph } = await import('../src/engine/mapGraphs/applyGraph')
  const { id, layer } = await makeMap(recipe(LAND, 40))
  const world = worlds.create('Followed').id
  for (const name of ['west', 'east']) worlds.put(world, 'region', name, { Name: name }, 'template')
  const map = await addMap(world, id)
  const target = { kind: 'world', world, map } as const
  const cells = () => MapCells.of(mapSpace(wholeOf(worlds.mapRead(world, map)!), layer))
  const use = () => worlds.outlineUse(world, map)!
  const regions = () => use().cellRegions ?? {}
  const middle = 20 * 32
  worlds.saveUseOnly(world, { ...use(), cellRegions: Object.fromEntries(cells().all().map((c) => [c.id, c.site.x < middle ? 'west' : 'east'])) })
  const start = use()
  const before = cells()

  const change = await applyGraph({ target, graph: { ...recipe(LAND, 90), seed: 'elsewhere' }, into: layer, label: 'Bigger' })
  assert.ok(change.cells.made.length && change.cells.removed.length)
  const follows = () => {
    const after = cells()
    const owners = regions()
    for (const cell of after.all()) {
      const was = before.at(cell.site)
      assert.equal(owners[cell.id], was ? start.cellRegions![was.id] : undefined, `${cell.id} at ${cell.site.x},${cell.site.y}`)
    }
    assert.ok(Object.keys(owners).every((cell) => after.find(cell)), 'no region is left on a cell that went')
  }
  follows()
  assert.deepEqual(new Set(Object.values(regions())), new Set(['west', 'east']))
  // The studio, holding the map as it was, works out the same regions from the change.
  const step = regionsStep(start, change.cells)
  assert.deepEqual(step.done(start).cellRegions, regions())

  const back = await undoChange(target, change.undo)
  worlds.saveUseOnly(world, step.undone(use()))
  assert.deepEqual(regions(), start.cellRegions)
  await undoChange(target, back.undo)
  worlds.saveUseOnly(world, step.done(use()))
  follows()

  // With no studio open (a board), the regions follow just the same.
  await applyMapGraph(LAND, target, { seed: 'board', width: 90, height: 90 })
  assert.deepEqual(new Set(Object.values(regions())), new Set(['west', 'east']))
})

test('a world updated from its Map Studio map keeps its regions in place on the new cells', async () => {
  const { worlds } = await import('../src/engine/worlds/store')
  const { refreshWorldMap } = await import('../src/engine/worlds/worldMaps')
  const { addMap } = await import('./support/addMap')
  const { MapCells } = await import('../src/shared/game/cells/MapCells')
  const { mapSpace } = await import('../src/shared/mapLayers/completeMap')
  for (const reset of [false, true]) {
    const { id, layer } = await makeMap(recipe(LAND, 40))
    const world = worlds.create(reset ? 'Taken anew' : 'Updated').id
    for (const name of ['west', 'east']) worlds.put(world, 'region', name, { Name: name }, 'template')
    const map = await addMap(world, id)
    const cells = () => MapCells.of(mapSpace(wholeOf(worlds.mapRead(world, map)!), layer))
    const use = () => worlds.outlineUse(world, map)!
    const before = cells()
    const painted = Object.fromEntries(before.all().map((c) => [c.id, c.site.x < 20 * 32 ? 'west' : 'east']))
    worlds.saveUseOnly(world, { ...use(), cellRegions: painted })

    await applyGraph({ target: { kind: 'blueprint', map: id }, graph: { ...recipe(LAND, 90), seed: 'elsewhere' }, into: layer, label: 'Bigger' })
    await refreshWorldMap(world, map, reset)
    const after = cells()
    const owners = use().cellRegions ?? {}
    assert.deepEqual(after.ids(), MapCells.of(mapSpace(now(id), layer)).ids(), 'the world has the new cells')
    for (const cell of after.all()) {
      const was = before.at(cell.site)
      assert.equal(owners[cell.id], was ? painted[was.id] : undefined)
    }
    assert.deepEqual(new Set(Object.values(owners)), new Set(['west', 'east']))
    assert.ok(Object.keys(owners).every((cell) => after.find(cell)))

    if (reset) continue
    // Another map in place of the template's one map layer, as importing a file over it leaves it.
    const other = await makeMap({ ...recipe(LAND, 60), seed: 'imported' })
    maps.replaceWith(id, { ...maps.read(other.id)!, outline: { ...maps.read(other.id)!.outline, id } })
    await refreshWorldMap(world, map, false)
    const imported = MapCells.of(mapSpace(wholeOf(worlds.mapRead(world, map)!), other.layer))
    const taken = use().cellRegions ?? {}
    for (const cell of imported.all()) {
      const was = after.at(cell.site)
      assert.equal(taken[cell.id], was ? owners[was.id] : undefined)
    }
    assert.deepEqual(new Set(Object.values(taken)), new Set(['west', 'east']))
  }
})

test('apply keeps what stands in the map layer; apply and clear empties that layer alone and keeps its id', async () => {
  const { id, layer } = await makeMap(recipe(LAND, 64))
  let other = ''
  edit(id, (map) => {
    const more = withNewSpace(map, 'Dungeon', 40, 40)
    other = more.layer.id
    return more.map
  })
  const spawn = (at: { x: number; y: number }) => [{ id: crypto.randomUUID(), label: 'Start', at, isDefault: true }]
  edit(id, (map) => changeMapSpace(map, layer, (s) => ({ ...s, spawnPoints: spawn({ x: 50, y: 50 }) })))
  edit(id, (map) => changeMapSpace(map, other, (s) => ({ ...s, spawnPoints: spawn({ x: 90, y: 90 }) })))
  const target = { kind: 'blueprint', map: id } as const

  await applyGraph({ target, graph: recipe(LAND, 64), into: layer, label: 'Apply' })
  assert.equal(layerOf(now(id), layer).spawnPoints?.length, 1)

  const ground = tileLayersIn(layerOf(now(id), layer).layers)[0].id
  const before = now(id)
  const change = await applyGraph({ target, graph: recipe(LAND, 100), into: layer, clear: true, label: 'Apply and clear' })
  const cleared = now(id)
  assert.deepEqual(mapSpaces(cleared).map((l) => l.id), mapSpaces(before).map((l) => l.id))
  assert.equal(tileLayersIn(layerOf(cleared, layer).layers)[0].id, ground)
  assert.equal(painted(cleared, layer), 100 * 100)
  assert.equal(layerOf(cleared, layer).spawnPoints, undefined)
  assert.equal(layerOf(cleared, other).spawnPoints?.length, 1)
  await undoChange(target, change.undo)
  assert.deepEqual(now(id).layers, before.layers)
})
