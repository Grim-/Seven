import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { TileLayerData } from '../src/shared/maps'
import { TileWriter } from '../src/shared/mapLayers/tileGrid'
import { COLLISION_CHUNK as C } from '../src/shared/mapLayers/chunk'
import { addMap } from './support/addMap'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-map-files-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { wholeEdit, wholeOf } = await import('./support/storedMaps')

const paint = (n: number) => Array.from({ length: C * C }, (_, i) => (i === n ? 1 : 0))

async function setup() {
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { maps } = await import('../src/engine/maps/store')
  const base = completeMapLayer('Land', 2 * C, 2 * C)
  const ground = base.layers[0] as TileLayerData
  const writer = new TileWriter(ground, base.area)
  writer.set(C + 18, C + 8, 7)
  const layer = { ...base, layers: [writer.done(ground)], collision: { types: ['wall'], chunks: { '0,0': paint(3), '1,1': paint(5) } } }
  const map = maps.create('Island', { tile: { w: 32, h: 32 }, layers: [layer] })
  return { maps, map, layer }
}

test('a map keeps each chunk in its own file, reads back the same, and writes only what changed', async () => {
  const { maps, map, layer } = await setup()
  const dir = maps.chunkDir(map.id)
  const folder = path.join(dir, layer.id)
  assert.deepEqual(fs.readdirSync(folder).sort(), ['0_0.json', '1_1.json'])
  const own = JSON.parse(fs.readFileSync(maps.file(map.id), 'utf8'))
  assert.deepEqual(own.layers[0].collision.chunks, undefined, "the map's own file keeps no chunks")
  assert.deepEqual((wholeOf(maps.read(map.id)!).layers[0] as typeof layer).collision.chunks, layer.collision.chunks)
  const groundId = layer.layers[0].id
  assert.deepEqual(fs.readdirSync(path.join(dir, groundId)), ['1_1.json'], 'a tile layer keeps only its chunks with tiles, each in its own file')
  assert.deepEqual(((wholeOf(maps.read(map.id)!).layers[0] as typeof layer).layers[0] as TileLayerData).chunks, (layer.layers[0] as TileLayerData).chunks)
  assert.equal(own.layers[0].layers[0].chunks, undefined, "the map's own file keeps no tiles")
  const before = fs.statSync(path.join(folder, '1_1.json')).mtimeMs
  await new Promise((r) => setTimeout(r, 20))
  const changed = { ...layer, collision: { ...layer.collision, chunks: { '0,0': paint(7), '1,1': paint(5) } } }
  const read = maps.read(map.id)!
  maps.saveParts(wholeEdit(read, { ...wholeOf(read), layers: [changed] }))
  assert.equal(fs.statSync(path.join(folder, '1_1.json')).mtimeMs, before, 'an unchanged chunk is not written')
  const again = maps.read(map.id)!
  maps.saveParts(wholeEdit(again, { ...wholeOf(again), layers: [{ ...changed, collision: { ...changed.collision, chunks: { '0,0': paint(7) } } }] }))
  assert.deepEqual(fs.readdirSync(folder), ['0_0.json'], 'a chunk the map no longer has goes')
  maps.remove(map.id)
  assert.ok(!fs.existsSync(dir), "removing the map removes its chunks")
})

test('a world keeps each map in its own file, reads one alone, and the conversion moves a map kept the old way into its own files', async () => {
  const { maps, map, layer } = await setup()
  const { worlds } = await import('../src/engine/worlds/store')
  const { registeredConversions } = await import('../src/engine/conversions')
  const world = worlds.create('Files')
  await addMap(world.id, map.id)
  const own = path.join(worlds.folder(world.id), 'maps', map.id + '.json')
  assert.ok(fs.existsSync(own), 'the map has its own file')
  const list = JSON.parse(fs.readFileSync(worlds.usesFile(world.id), 'utf8'))
  assert.equal(list.maps[0].instance, undefined, "the world's map list keeps no map")
  const alone = wholeOf(worlds.mapRead(world.id, map.id)!)
  assert.equal(worlds.outlineUses(world.id)[0].map, map.id)
  assert.deepEqual((alone.layers[0] as typeof layer).collision.chunks, layer.collision.chunks)
  assert.equal(worlds.mapRead(world.id, 'nowhere'), null)

  // The old way: every map inside the world's map file, its chunks inline. The store reads it no more; the conversion moves it.
  const inline = { ...list, maps: list.maps.map((row: Record<string, unknown>) => ({ ...row, instance: { ...wholeOf(maps.read(map.id)!), id: map.id } })) }
  fs.rmSync(path.join(worlds.folder(world.id), 'maps'), { recursive: true, force: true })
  fs.writeFileSync(worlds.usesFile(world.id), JSON.stringify(inline))
  assert.throws(() => worlds.outlineUse(world.id, map.id), /World map files conversion/)
  const conversion = registeredConversions().find((c) => c.id === 'world-map-files')!
  assert.ok(conversion.inspect(), 'the conversion finds the map kept inside the list')
  await conversion.apply({})
  assert.equal(conversion.inspect(), null, 'and leaves none behind')
  assert.ok(fs.existsSync(own), 'the map is moved into its own file')
  assert.equal(JSON.parse(fs.readFileSync(worlds.usesFile(world.id), 'utf8')).maps[0].instance, undefined, "the world's map list keeps no map")
  assert.deepEqual((wholeOf(worlds.mapRead(world.id, map.id)!).layers[0] as typeof layer).collision.chunks, layer.collision.chunks, 'every chunk is kept')
  worlds.dropMap(world.id, map.id)
  assert.ok(!fs.existsSync(own), "dropping a map removes its file")
})

test('a world map is read a chunk at a time: its outline holds no chunks, and only the chunks asked for are loaded', async () => {
  const { maps, map, layer } = await setup()
  const { worlds } = await import('../src/engine/worlds/store')
  const { HeldMap } = await import('../src/shared/mapLayers')
  const world = worlds.create('Held')
  await addMap(world.id, map.id)
  const outline = worlds.mapOutline(world.id, map.id)!
  const groundId = layer.layers[0].id
  assert.deepEqual(outline.layers[layer.id].chunks, ['0,0', '1,1'])
  assert.deepEqual(outline.layers[groundId].chunks, ['1,1'])
  assert.deepEqual(((outline.use.instance.layers[0] as typeof layer).layers[0] as TileLayerData).chunks, {}, 'the outline holds no tiles')
  const asked: Record<string, string[]>[] = []
  const held = new HeldMap(outline.use.instance, outline.layers, async (want) => (asked.push(want), worlds.mapChunks(world.id, map.id, want)))
  await held.need([{ space: layer.id, column: 0, row: 0, columns: 4, rows: 4 }])
  assert.deepEqual(asked, [{ [layer.id]: ['0,0'] }], 'only the chunk under the area is read, and only chunks the map has')
  assert.deepEqual((held.map().layers[0] as typeof layer).collision.chunks, { '0,0': layer.collision.chunks['0,0'] })
  assert.throws(() => held.tile((outline.use.instance.layers[0] as typeof layer).layers[0] as TileLayerData, C + 18, C + 8), /isn't loaded/)
  await held.need([{ space: layer.id, column: C + 8, row: C, columns: 20, rows: 20 }])
  assert.equal(held.tile((outline.use.instance.layers[0] as typeof layer).layers[0] as TileLayerData, C + 18, C + 8), 7)
  held.keep([{ space: layer.id, column: C + 8, row: C, columns: 20, rows: 20 }])
  assert.deepEqual(Object.keys((held.map().layers[0] as typeof layer).collision.chunks), ['1,1'], 'chunks out of use are let go')
  worlds.dropMap(world.id, map.id)
  maps.remove(map.id)
})

test('saving how a world uses a map from its outline changes the use and leaves the stored map and its chunks as they were', async () => {
  const { maps, map, layer } = await setup()
  const { worlds } = await import('../src/engine/worlds/store')
  const world = worlds.create('Outline save')
  await addMap(world.id, map.id)
  const folder = path.join(worlds.folder(world.id), 'maps', map.id, layer.id)
  const own = path.join(worlds.folder(world.id), 'maps', map.id + '.json')
  const fileBefore = fs.readFileSync(own, 'utf8')
  const chunksBefore = fs.readdirSync(folder).sort()
  const use = worlds.outlineUse(world.id, map.id)!
  assert.throws(() => worlds.saveUseOnly(world.id, { ...use, cellRegions: { a: 'north' } }), /Unknown cell a/, 'a region on a cell the map has not is refused')
  worlds.saveUseOnly(world.id, { ...use, layers: [{ id: 'deck', name: 'Deck', parent: null, gating: {} }] })
  assert.equal(worlds.outlineUse(world.id, map.id)!.layers?.[0]?.name, 'Deck', 'the use is saved')
  assert.equal(fs.readFileSync(own, 'utf8'), fileBefore, "the map's own file is not written")
  assert.deepEqual(fs.readdirSync(folder).sort(), chunksBefore, 'every chunk is kept')
  assert.deepEqual((wholeOf(worlds.mapRead(world.id, map.id)!).layers[0] as typeof layer).collision.chunks, layer.collision.chunks)
  worlds.dropMap(world.id, map.id)
  maps.remove(map.id)
})

test('the engine checks sight on a world map reading only the chunks under the line', async () => {
  const { maps, map, layer } = await setup()
  const { worlds } = await import('../src/engine/worlds/store')
  const { EngineHeldMap } = await import('../src/engine/worlds/heldMaps')
  const { registerCollisionType } = await import('../src/shared/game/collisionTypes')
  const dropWall = registerCollisionType({
    id: 'wall',
    label: 'Wall',
    passage: 'never',
    color: '#e04050',
    blocksSight: true,
    crossWhen: [],
    moveCost: 1,
    onEnter: '',
    onLeave: ''
  })
  try {
    const world = worlds.create('Sight')
    await addMap(world.id, map.id)
    const outline = worlds.mapOutline(world.id, map.id)!
    const across = new EngineHeldMap(world.id, outline)
    assert.equal(across.inSight({}, layer.id, { x: 16, y: 16 }, { x: 7 * 32 + 16, y: 16 }), false, 'the wall at column 3 blocks it')
    assert.equal(across.held.holds(layer.id, '1,1'), false, 'the far chunk is never read')
    const below = new EngineHeldMap(world.id, outline)
    assert.equal(below.inSight({}, layer.id, { x: 16, y: 48 }, { x: 7 * 32 + 16, y: 48 }), true, 'a row below it is clear')
    worlds.dropMap(world.id, map.id)
    maps.remove(map.id)
  } finally {
    dropWall()
  }
})

const same = (a: { layers: unknown }, b: { layers: unknown }) => assert.deepEqual(JSON.parse(JSON.stringify(a.layers)), JSON.parse(JSON.stringify(b.layers)))
const entry = (id: string) => id

test('a map is exported and imported chunk by chunk, and a bundle carrying it whole still imports', async () => {
  const { maps, map, layer } = await setup()
  const { mapPacking } = await import('../src/engine/portability/kindPackers')
  const packing = mapPacking()
  const packed = packing.pack(map.id) as { map: { layers: (typeof layer)[] }; chunks: Record<string, string[]> }
  assert.equal(packed.map.layers[0].collision.chunks['0,0'], undefined, 'the packed outline holds no chunk')
  assert.deepEqual([...packed.chunks[layer.id]].sort(), ['0,0', '1,1'], 'every chunk is named, to be carried as a file of its own')
  const carried = packing.files!(map.id)!
  const how = { replace: null, parent: null, entry, files: (name: string) => carried.read(name) }
  const copy = packing.unpack(JSON.parse(JSON.stringify(packed)), how)
  assert.notEqual(copy, map.id)
  same(wholeOf(maps.read(copy)!), wholeOf(maps.read(map.id)!))
  assert.deepEqual(fs.readdirSync(path.join(maps.chunkDir(copy), layer.id)).sort(), ['0_0.json', '1_1.json'], 'the import writes a file per chunk')
  const old = packing.unpack(JSON.parse(JSON.stringify(wholeOf(maps.read(map.id)!))), how)
  same(wholeOf(maps.read(old)!), wholeOf(maps.read(map.id)!))
  // A bundle from before maps could grow: its map layer has a size and no area.
  const legacy = JSON.parse(JSON.stringify(wholeOf(maps.read(map.id)!)))
  const { area: _none, ...land } = legacy.layers[0]
  const before = maps.list().length
  assert.throws(() => packing.unpack({ ...legacy, layers: [{ ...land, columns: 2 * C, rows: 2 * C }] }, how), /made by an earlier Seven/)
  assert.equal(maps.list().length, before, 'and leaves no map behind')
  for (const id of [map.id, copy, old]) maps.remove(id)
})

test('a world is exported and imported with each map chunk by chunk', async () => {
  const { maps, map, layer } = await setup()
  const { worlds } = await import('../src/engine/worlds/store')
  const { worldPacking } = await import('../src/engine/portability/kindPackers')
  const world = worlds.create('Carried')
  await addMap(world.id, map.id)
  const packing = worldPacking()
  const packed = packing.pack(world.id) as { maps: { use: { map: string }; map: { chunks: Record<string, string[]> } }[] }
  assert.equal(packed.maps.length, 1)
  assert.deepEqual([...packed.maps[0].map.chunks[layer.id]].sort(), ['0,0', '1,1'])
  const carried = packing.files!(world.id)!
  const landed = packing.unpack(JSON.parse(JSON.stringify(packed)), { replace: null, parent: null, entry, files: (name: string) => carried.read(name) })
  same(wholeOf(worlds.mapRead(landed, map.id)!), wholeOf(worlds.mapRead(world.id, map.id)!))
  assert.ok(fs.existsSync(worlds.mapFile(landed, map.id)), 'the imported map has its own file')
  worlds.dropMap(world.id, map.id)
  worlds.dropMap(landed, map.id)
  maps.remove(map.id)
})

test('resizing a held map reads and writes only the chunks at its edges', async () => {
  const { maps, map, layer } = await setup()
  const { HeldMap, mapLayerType } = await import('../src/shared/mapLayers')
  const { keptIn } = await import('../src/shared/mapLayers/tilesKept')
  const outline = maps.outline(map.id)!
  const asked: string[] = []
  const held = new HeldMap(outline.map, outline.layers, async (want) => (asked.push(...Object.values(want).flat()), maps.chunks(map.id, want)))
  const area = { column: 0, row: 0, columns: C + 16, rows: C + 16 }
  const resize = (l: Parameters<typeof mapLayerType>[0]) => ({ ...mapLayerType(l).trimmed(l, keptIn(area)), area }) as typeof l
  await held.pin('resize', held.trimReach(layer.id, area))
  assert.ok(asked.length > 0 && !asked.includes('0,0'), 'the chunk wholly inside both sizes is never read')
  const from = held.joined(outline.map)
  const next = held.edit(from, { ...from, layers: from.layers.map(resize) })
  const edit = held.takeEdit(next)
  assert.ok(Object.values(edit.parts).every((keys) => !('0,0' in keys)), 'the chunk wholly inside both sizes is not written')
  const keptFile = path.join(maps.chunkDir(map.id), layer.id, '0_0.json')
  const before = fs.statSync(keptFile).mtimeMs
  maps.saveParts(edit)
  assert.equal(fs.statSync(keptFile).mtimeMs, before, 'its file is left as it was')
  const saved = wholeOf(maps.read(map.id)!).layers[0] as typeof layer
  const ground = saved.layers[0] as TileLayerData
  assert.deepEqual(saved.area, area)
  assert.ok(!Object.values(ground.chunks).some((part) => part.includes(7)), 'the tile past the new edge goes')
  assert.deepEqual(saved.collision.chunks, { '0,0': paint(3), '1,1': paint(5) }, 'collision inside the new size is kept')
  maps.remove(map.id)
})

test('cells are made a batch of chunks at a time, each batch saved, writing only the complete map', async () => {
  const { maps, map, layer } = await setup()
  const { makeCellsInBatches } = await import('../src/engine/maps/makeCells')
  const { WorkTracker } = await import('../src/shared/work')
  const { bakeFrom } = await import('../src/shared/mapBake')
  const { MapCells } = await import('../src/shared/game/cells/MapCells')
  const { mapSpace } = await import('../src/shared/mapLayers/completeMap')
  const terrain = { atlas: () => undefined, terrainType: () => null }
  const read = maps.read(map.id)!
  const whole = MapCells.of(mapSpace(await bakeFrom(wholeOf(read), terrain, ['tiles']), layer.id))
  const tracker = new WorkTracker({ prefix: 't-', failed: () => undefined, later: () => undefined })
  const saves: string[][] = []
  await tracker.run({ label: 'Cells', area: 'maps' }, (work) =>
    makeCellsInBatches(read, terrain, (edit) => {
      saves.push(Object.keys(edit.parts))
      maps.saveParts(edit)
    }, 1, work)
  )
  assert.ok(saves.length > 1, 'one save per batch')
  assert.ok(saves.every((ids) => ids.length === 1 && ids[0] === layer.id), 'only the complete map is written; no tile layer is')
  assert.equal(tracker.list()[0].done, tracker.list()[0].total, 'every chunk was counted')
  const made = MapCells.of(mapSpace(wholeOf(maps.read(map.id)!), layer.id))
  assert.ok(made.any, 'the map has cells')
  assert.equal(made.ids().size, whole.ids().size, 'as many cells as making them from the whole map')
  maps.remove(map.id)
})

/** What a generator made over a map of 2×2 chunks: its tiles numbered by cell. */
async function madeResult() {
  const { blankMap } = await import('../src/shared/graphTypes')
  const map = blankMap(2 * C, 2 * C, 1)
  for (let i = 0; i < 4 * C * C; i++) map.tiles[i] = (i % 7) + 1
  return { map, anchors: null, terrains: { '1': 'grass' }, goBetween: true, name: 'Test' }
}

test('a made map is kept a chunk at a time: whole only with every chunk, read and changed by part from its chunks', async () => {
  const { storeMade, readStoredMade, readMadeWindow, writeMadeWindow, madeHeldOver, madeKeptWhole, splitMade } = await import('../src/shared/mapGen/storedMap')
  const { completeMapChunks } = await import('../src/shared/mapLayers/storedChunks')
  const made = await madeResult()
  const layer = { id: 'L', kind: 'map', columns: 2 * C, rows: 2 * C, collision: { types: [], chunks: {} }, made: storeMade(made) }
  const { kept, chunks } = completeMapChunks.split(layer)
  assert.deepEqual(Object.keys(chunks).sort(), ['0,0', '0,1', '1,0', '1,1'], 'each chunk holds its cells of the made map')
  assert.equal(madeKeptWhole(JSON.parse(JSON.stringify(kept.made))), false, 'the outline keeps no grid whole')
  completeMapChunks.check(kept, chunks)
  assert.throws(() => completeMapChunks.check(kept, { '2,0': chunks['0,0'] }), /does not fit/, 'a chunk outside the made map is refused')
  const whole = completeMapChunks.join(kept, chunks)
  assert.deepEqual([...readStoredMade(whole.made as never)!.map.tiles], [...made.map.tiles])
  assert.equal(JSON.stringify(whole.made), JSON.stringify(storeMade(made)), 'joined whole, it is written out as it was made')
  const part = completeMapChunks.join(kept, { '1,1': chunks['1,1'] })
  const stored = part.made as never
  assert.equal(readStoredMade(stored), null, 'held in part, it is not whole')
  assert.equal(madeHeldOver(stored, C, C, 8, 8), true)
  assert.equal(madeHeldOver(stored, 0, 0, 8, 8), false)
  assert.equal(readMadeWindow(stored, 0, 0, 8, 8), null, 'a part over a chunk not held is not read')
  const window = readMadeWindow(stored, C + 8, C + 8, 4, 4)!
  assert.deepEqual([window.column, window.row, window.made.map.width, window.made.map.height], [C, C, C, C], 'a part is read as the whole chunks it reaches')
  assert.equal(window.made.map.tiles[C * C - 1], made.map.tiles[4 * C * C - 1])
  assert.deepEqual(Object.keys(completeMapChunks.split(part).chunks), ['1,1'], 'only the chunks held are split out')
  assert.equal(madeKeptWhole(JSON.parse(JSON.stringify(part.made))), false, 'held in part, it is written out as its outline')
  const tiles = window.made.map.tiles.map((t, i) => (i === C * C - 1 ? 99 : t))
  const changed = writeMadeWindow(stored, { ...window, made: { ...window.made, map: { ...window.made.map, tiles } } })
  assert.deepEqual(Object.keys(splitMade(changed).chunks), ['1,1'], 'a part put back changes only its chunks')
  assert.notEqual(splitMade(changed).chunks['1,1'], splitMade(stored).chunks['1,1'])
  const same = writeMadeWindow(stored, window)
  assert.equal(splitMade(same).chunks['1,1'], splitMade(stored).chunks['1,1'], 'a chunk put back as it was stays the same')
  const rest = Object.fromEntries(['0,0', '0,1', '1,0'].map((k) => [k, chunks[k]]))
  const filled = readStoredMade(completeMapChunks.join({ ...part, made: changed }, rest).made as never)!
  assert.equal(filled.map.tiles[4 * C * C - 1], 99, 'chunks read later fill it in, with the change')
  assert.equal(filled.map.tiles[0], made.map.tiles[0])
})

/** Puts a stored map's made map back as maps kept it before: whole in its own file, its chunk files without it. */
function keepMadeWhole(file: string, dir: string, whole: unknown) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  const layer = raw.layers[0]
  const folder = path.join(dir, layer.id)
  const before: Record<string, unknown> = {}
  layer.chunkFiles = layer.chunkFiles.filter((key: string) => {
    const at = path.join(folder, key.replace(',', '_') + '.json')
    const { made: _made, ...rest } = JSON.parse(fs.readFileSync(at, 'utf8'))
    if (!Object.keys(rest).length) {
      fs.rmSync(at)
      return false
    }
    before[key] = rest
    fs.writeFileSync(at, JSON.stringify(rest))
    return true
  })
  layer.made = whole
  fs.writeFileSync(file, JSON.stringify(raw))
  return before
}

test('made maps kept whole are converted to chunks, with World baselines kept in step', async () => {
  const { storeMade, readStoredMade, madeKeptWhole } = await import('../src/shared/mapGen/storedMap')
  const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
  const { withLayersWhole } = await import('../src/engine/maps/chunkFiles')
  const { maps } = await import('../src/engine/maps/store')
  const { worlds } = await import('../src/engine/worlds/store')
  const { registeredConversions } = await import('../src/engine/conversions')
  const { BY_CHUNK, cellsKey, chunkKey, hashOf, outlineHashes, templateHashes } = await import('../src/engine/worlds/mapTemplate')
  const made = await madeResult()
  const base = completeMapLayer('Land', 2 * C, 2 * C)
  const layer = { ...base, collision: { types: ['wall'], chunks: { '0,0': paint(3), '1,1': paint(5) } }, made: storeMade(made) }
  const map = maps.create('Made', { tile: { w: 32, h: 32 }, layers: [layer] })
  const madeOf = (read: ReturnType<typeof maps.read>) => readStoredMade((withLayersWhole(read!, new Set([layer.id]), false).layers[0] as typeof layer).made)
  assert.equal(madeKeptWhole(JSON.parse(fs.readFileSync(maps.file(map.id), 'utf8')).layers[0].made), false, "a map's own file keeps no made map whole")
  assert.deepEqual([...madeOf(maps.read(map.id))!.map.tiles], [...made.map.tiles], 'it reads back whole from its chunks')
  const world = worlds.create('Made')
  await addMap(world.id, map.id)

  // As maps were kept before: each made map whole in its map's own file, and the copy's baseline hashing it so.
  const whole = JSON.parse(JSON.stringify(storeMade(made)))
  const blueprintParts = keepMadeWhole(maps.file(map.id), maps.chunkDir(map.id), whole)
  const copyParts = keepMadeWhole(worlds.mapFile(world.id, map.id), worlds.mapChunkDir(world.id, map.id), whole)
  assert.deepEqual(copyParts, blueprintParts)
  const outline = worlds.mapOutline(world.id, map.id)!.use.instance
  const oldOutline = { ...outline, layers: outline.layers.map((l) => (l.id === layer.id ? { ...l, made: whole } : l)) }
  const oldBaseline: Record<string, string> = { [BY_CHUNK]: '1', ...outlineHashes(oldOutline) }
  const info = worlds.mapRead(world.id, map.id)!.layers[layer.id]
  if (info.cells !== undefined) oldBaseline[cellsKey(layer.id)] = hashOf(info.cells)
  for (const [key, part] of Object.entries(copyParts)) oldBaseline[chunkKey(layer.id, key)] = hashOf(part)
  const use = worlds.outlineUse(world.id, map.id)!
  const others = Object.entries(use.templateHashes ?? {}).filter(([key]) => !key.startsWith(chunkKey(layer.id, '')))
  worlds.saveUseOnly(world.id, { ...use, templateHashes: { ...Object.fromEntries(others), ...oldBaseline } })
  const read = maps.read(map.id)!
  assert.throws(() => maps.saveParts(wholeEdit(read, wholeOf(read))), /pending map conversions/, 'a map kept so is never saved')

  const conversion = registeredConversions().find((c) => c.id === 'map-made-chunks')!
  assert.ok(conversion.inspect(), 'the conversion finds both')
  await conversion.apply({})
  assert.equal(conversion.inspect(), null, 'nothing is left to convert')
  for (const read of [maps.read(map.id), worlds.mapRead(world.id, map.id)]) {
    assert.deepEqual([...madeOf(read)!.map.tiles], [...made.map.tiles], 'the made map reads back whole')
    assert.deepEqual((wholeOf(read!).layers[0] as typeof layer).collision.chunks, layer.collision.chunks, 'collision is kept')
  }
  const rebased = worlds.outlineUse(world.id, map.id)!.templateHashes!
  const now = templateHashes(worlds.mapRead(world.id, map.id)!)
  for (const [key, hash] of Object.entries(now)) assert.equal(rebased[key], hash, `the baseline says the copy is as its Blueprint was: ${key}`)
  maps.remove(map.id)
})

test('tile layers kept with all their tiles in their map file are converted to chunk files, and their maps are never saved before', async () => {
  const { maps } = await import('../src/engine/maps/store')
  const { registeredConversions } = await import('../src/engine/conversions')
  const { tileAt } = await import('../src/shared/mapLayers/tileGrid')
  const { map, layer } = await setup()
  const groundId = layer.layers[0].id
  // As maps were kept before: every tile of the layer in the map's own file, row by row, no chunk files.
  const raw = JSON.parse(fs.readFileSync(maps.file(map.id), 'utf8'))
  const tiles = new Array(4 * C * C).fill(0)
  tiles[(C + 8) * 2 * C + C + 18] = 7
  tiles[2 * 2 * C + 3] = 9
  raw.layers[0].layers[0] = { ...raw.layers[0].layers[0], columns: 2 * C, rows: 2 * C, tiles }
  delete raw.layers[0].layers[0].chunkFiles
  fs.rmSync(path.join(maps.chunkDir(map.id), groundId), { recursive: true, force: true })
  fs.writeFileSync(maps.file(map.id), JSON.stringify(raw))
  const read = maps.read(map.id)!
  assert.throws(() => maps.saveParts(wholeEdit(read, wholeOf(read))), /pending map conversions/, 'a map kept so is never saved')

  const conversion = registeredConversions().find((c) => c.id === 'map-whole-parts')!
  assert.ok(conversion.inspect(), 'the conversion finds it')
  await conversion.apply({})
  assert.equal(conversion.inspect(), null, 'nothing is left to convert')
  const own = JSON.parse(fs.readFileSync(maps.file(map.id), 'utf8'))
  assert.equal(own.layers[0].layers[0].tiles, undefined, "the map's own file keeps no tiles")
  assert.deepEqual(own.layers[0].layers[0].chunkFiles, ['0,0', '1,1'])
  const ground = (wholeOf(maps.read(map.id)!).layers[0] as typeof layer).layers[0] as TileLayerData
  assert.equal(tileAt(ground, C + 18, C + 8), 7)
  assert.equal(tileAt(ground, 3, 2), 9)
  assert.deepEqual((wholeOf(maps.read(map.id)!).layers[0] as typeof layer).collision.chunks, layer.collision.chunks, 'collision is kept')
  maps.remove(map.id)
})
