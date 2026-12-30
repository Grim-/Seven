/**
 * The pictures a map's chunks are drawn from at middle zoom, made as the chunks are saved, on a real store in a temp folder:
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-chunk-pictures.ts`.
 */
import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-chunk-pictures-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { data } = await import('../src/engine/data/hub')
const { maps } = await import('../src/engine/maps/store')
const { drawChunkPicture } = await import('../src/engine/maps/chunkPictures')
const { applyGraph, undoChange } = await import('../src/engine/mapGraphs/applyGraph')
const { mapPacking } = await import('../src/engine/portability/kindPackers')
const { readPng, writePng } = await import('../src/engine/util/png')
const { completeMapLayer, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { outlineEdit } = await import('../src/shared/mapLayers')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { mapRecipeRegistry } = await import('../src/shared/mapGen')

const { addMap } = await import('./support/addMap')

/** A file's bytes as text, a character a byte. */
const readableText = (bytes: Buffer): string => bytes.toString('latin1')

type MapGraph =import('../src/shared/mapGraphs').MapGraph

after(() => fs.rmSync(home, { recursive: true, force: true }))

const C = 128
const [RED, BLUE, CLEAR, GREEN] = [[255, 0, 0, 255], [0, 0, 255, 255], [0, 0, 0, 0], [0, 255, 0, 255]]

/** Two tiles of 16 pixels: the first red but for a green top-right quarter, the second blue on the left and clear on the right. */
function tilesPicture(): Buffer {
  const rgba = new Uint8Array(32 * 16 * 4)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) rgba.set(x < 16 ? (x >= 8 && y < 8 ? GREEN : RED) : x < 24 ? BLUE : CLEAR, (y * 32 + x) * 4)
  }
  return writePng({ width: 32, height: 16, rgba })
}

const sheet = (image: string) => ({ id: 'ts', name: 'Tiles', image, first: 1, tile: { w: 16, h: 16 }, columns: 2, count: 2, margin: 0, spacing: 0 })
const stored = (name: string, bytes: Buffer) => data.assets.registerBytes(name, bytes, { tool: null, sessionId: null, original: null })

/** Every picture a map has that matches its chunks now, decoded, against the chunks its tile layers have. */
function pictures(id: string) {
  const outline = maps.outline(id)!
  const layers = mapSpaces(outline.map).flatMap((space) => tileLayersIn(space.layers))
  const want = Object.fromEntries(layers.map((l) => [l.id, outline.layers[l.id]?.chunks ?? []]))
  return { outline, want, got: maps.chunkPictures(id, want) }
}

/** Every chunk has a picture, of its saved version, showing what drawing it now shows. */
function allReady(id: string, label: string): number {
  const { outline, want, got } = pictures(id)
  const parts = maps.chunks(id, want)
  let count = 0
  for (const [layer, keys] of Object.entries(want)) {
    for (const key of keys) {
      const picture = got[layer]?.[key]
      assert.ok(picture, `${label}: ${layer} ${key} has its picture`)
      assert.equal(picture.version, outline.layers[layer].versions[key], label)
      count++
      if (count > 2) continue
      const drawn = drawChunkPicture(parts[layer][key] as number[], outline.map.tilesets, outline.map.tile)
      assert.ok(Buffer.from(readPng(Buffer.from(picture.png, 'base64')).rgba).equals(Buffer.from(drawn.rgba)), `${label}: ${layer} ${key} shows its tiles`)
    }
  }
  assert.ok(count > 0, label)
  return count
}

test('a PNG written is read back the same', () => {
  const rgba = Uint8Array.from({ length: 5 * 3 * 4 }, (_, i) => (i * 37) % 256)
  assert.deepEqual(readPng(writePng({ width: 5, height: 3, rgba })), { width: 5, height: 3, rgba })
})

test('a chunk is drawn as a window draws it: each tile in its square, flipped and turned as it is placed', () => {
  const picture = stored('two.png', tilesPicture())
  const FLIP_H = 0x80000000
  const FLIP_V = 0x40000000
  const DIAGONAL = 0x20000000
  const part = new Array<number>(C * C).fill(0)
  part.splice(0, 6, 1, 1 + FLIP_H, 1 + FLIP_V, 2, 0, 2 + DIAGONAL)
  part.splice(C, 2, 1 + FLIP_H + FLIP_V, 1 + DIAGONAL + FLIP_H)
  const drawn = drawChunkPicture(part, [sheet(picture.id)], { w: 16, h: 16 })
  assert.deepEqual([drawn.width, drawn.height], [1024, 1024], 'eight pixels a tile')
  /** The colour in a quarter (0 left or top, 1 right or bottom) of a tile. */
  const quarter = (column: number, row: number, right: number, bottom: number) => {
    const at = ((row * 8 + bottom * 4 + 1) * drawn.width + column * 8 + right * 4 + 1) * 4
    return [...drawn.rgba.subarray(at, at + 4)]
  }
  /** Which quarter of tile 1 is green: [right, bottom]. */
  const green = (column: number, row: number) => [[0, 0], [1, 0], [0, 1], [1, 1]].filter(([r, b]) => String(quarter(column, row, r, b)) === String(GREEN))
  assert.deepEqual(green(0, 0), [[1, 0]])
  assert.deepEqual(green(1, 0), [[0, 0]], 'flipped across')
  assert.deepEqual(green(2, 0), [[1, 1]], 'flipped down')
  assert.deepEqual(green(0, 1), [[0, 1]], 'flipped both ways')
  assert.deepEqual(green(1, 1), [[1, 1]], 'turned on its diagonal, then flipped across')
  assert.deepEqual([quarter(3, 0, 0, 0), quarter(3, 0, 1, 0)], [BLUE, CLEAR], 'what is clear stays clear')
  assert.deepEqual([quarter(5, 0, 1, 0), quarter(5, 0, 1, 1)], [BLUE, CLEAR], 'its left side is on top')
  assert.deepEqual(quarter(4, 0, 0, 0), CLEAR)
})

const recipe = (id: string): MapGraph => {
  const found = mapRecipeRegistry.list().find((r) => r.id === id)
  assert.ok(found, id)
  return structuredClone(found.graph)
}

test('Apply, a change to the map, Stamp and undo each end with every chunk’s picture made', async () => {
  const layer = completeMapLayer('Land', 64, 64)
  const { id } = maps.create('Baked', { tile: { w: 32, h: 32 }, layers: [layer] })
  const target = { kind: 'blueprint', map: id } as const
  const island = { ...recipe('builtin:proof:island-volcano'), width: 300, height: 260 }
  island.nodes = island.nodes.map((n) => (n.kind === 'root' ? { ...n, params: { ...n.params, 'inline:size': [300, 260] } } : n))
  await applyGraph({ target, graph: island, into: layer.id, label: 'Apply' })
  const whole = allReady(id, 'Apply')
  assert.ok(whole >= 4, 'more than one batch of ground')
  await applyGraph({ target, graph: island, into: layer.id, at: { column: 200, row: 90 }, label: 'Stamp' })
  assert.ok(allReady(id, 'Stamp') > whole, 'the map grew')
  const change = await applyGraph({ target, graph: recipe('builtin:mutate:cold-front'), into: layer.id, label: 'Change' })
  allReady(id, 'Change')
  await undoChange(target, change.undo)
  allReady(id, 'Undo')
  allReady(maps.duplicate(id, 'Copied').id, 'A copy')

  // An export carries the chunks and none of the pictures; importing it makes them again.
  const packing = mapPacking()
  const chunkCount = Object.values(maps.outline(id)!.layers).reduce((n, l) => n + l.chunks.length, 0)
  const files = packing.files!(id)!
  const carried = new Map([...files.names()].map((name) => [name, structuredClone(files.read(name))]))
  assert.equal(carried.size, chunkCount, 'one file a chunk, and nothing else')
  const packed = structuredClone(packing.pack(id))
  assert.ok(!JSON.stringify(packed).includes('picture"') && JSON.stringify(packed).length < 1024 * 1024)
  const landed = packing.unpack(packed, { files: (name) => carried.get(name), entry: (ref: string) => ref } as unknown as Parameters<typeof packing.unpack>[1])
  allReady(String(landed), 'Imported')

  // What it costs: the slowest layer's chunk, drawn and packed, and what it takes on disk.
  const { want, outline } = pictures(id)
  const [ground] = Object.keys(want)
  const parts = maps.chunks(id, { [ground]: want[ground] })[ground]
  let bytes = 0
  const started = performance.now()
  for (const part of Object.values(parts)) bytes += writePng(drawChunkPicture(part as number[], outline.map.tilesets, outline.map.tile)).length
  const each = Object.keys(parts).length
  console.log(`A chunk's picture: ${((performance.now() - started) / each).toFixed(0)} ms, ${(bytes / each / 1024).toFixed(0)} KB`)
})

test('a picture that no longer matches is never given, and goes with its chunk and layer', () => {
  const picture = stored('swap.png', tilesPicture())
  const base = completeMapLayer('Land', 2 * C, C)
  const { id } = maps.create('Painted', { tile: { w: 16, h: 16 }, tilesets: [sheet(picture.id)], layers: [base] })
  const layer = tileLayersIn(mapSpaces(maps.outline(id)!.map)[0].layers)[0].id
  const save = (parts: Record<string, unknown>) => maps.saveParts({ ...outlineEdit(maps.outline(id)!, maps.outline(id)!.map), parts: { [layer]: parts } })
  const file = (key: string) => path.join(maps.chunkDir(id) + '.overview', base.id, 'chunks', layer, key.replace(',', '_') + '.picture')
  save({ '0,0': new Array(C * C).fill(1), '1,0': new Array(C * C).fill(2) })
  assert.equal(allReady(id, 'Saved'), 2)
  const untouched = fs.statSync(file('1,0')).mtimeMs
  save({ '0,0': new Array(C * C).fill(2) })
  assert.equal(allReady(id, 'Saved again'), 2)
  assert.equal(fs.statSync(file('1,0')).mtimeMs, untouched, 'only the changed chunk is drawn again')

  // Another tileset picture draws all of it again.
  const other = stored('other.png', writePng({ width: 32, height: 16, rgba: new Uint8Array(32 * 16 * 4).fill(255) }))
  const outline = maps.outline(id)!
  maps.saveParts(outlineEdit(outline, { ...outline.map, tilesets: [sheet(other.id)] }))
  assert.equal(allReady(id, 'Another tileset'), 2)

  save({ '1,0': null })
  assert.equal(fs.existsSync(file('1,0')), false, 'an emptied chunk loses its picture')
  fs.writeFileSync(file('0,0'), Buffer.concat([Buffer.alloc(40, 'x'), fs.readFileSync(file('0,0')).subarray(40)]))
  assert.deepEqual(maps.chunkPictures(id, { [layer]: ['0,0'] }), {}, 'one drawn from something else is not given')
  const now = maps.outline(id)!
  maps.saveParts(outlineEdit(now, { ...now.map, layers: now.map.layers.map((l) => ({ ...l, layers: [] }) as typeof l) }))
  assert.equal(fs.existsSync(path.dirname(file('0,0'))), false, 'a layer taken out loses its pictures')
})

test('a world leaves in a Seven card without its maps’ pictures, and comes back with every one made again', async () => {
  await import('../src/engine/library/defs/ops')
  const { syncModuleKinds } = await import('../src/engine/library/moduleKinds')
  syncModuleKinds(new Set(['world', 'game']), [])
  const { worlds } = await import('../src/engine/worlds/store')
  const { portabilityExport, portabilityImport } = await import('../src/engine/portability/index')

  const picture = stored('world.png', tilesPicture())
  const base = completeMapLayer('Land', 2 * C, 2 * C)
  const { id } = maps.create('Realm map', { tile: { w: 16, h: 16 }, tilesets: [sheet(picture.id)], layers: [base] })
  const layer = tileLayersIn(mapSpaces(maps.outline(id)!.map)[0].layers)[0].id
  // Tiles in no pattern, so nothing packs away to next to nothing and the sizes below mean something.
  const noise = (seed: number) => Array.from({ length: C * C }, (_, i) => ((Math.imul(i + seed, 2654435761) >>> 13) % 2) + 1)
  const parts = { '0,0': noise(1), '1,0': noise(2), '0,1': noise(3), '1,1': noise(4) }
  maps.saveParts({ ...outlineEdit(maps.outline(id)!, maps.outline(id)!.map), parts: { [layer]: parts } })

  const world = worlds.create('Realm')
  const map = await addMap(world.id, id)
  /** Each of a world's maps' chunks: their tiles, and the picture of each. */
  const chunksOf = (worldId: string) =>
    worlds.mapOutlines(worldId).outlines.map((o) => {
      const layers = mapSpaces(o.use.instance).flatMap((space) => tileLayersIn(space.layers))
      const want = Object.fromEntries(layers.map((l) => [l.id, o.layers[l.id]?.chunks ?? []]))
      return { outline: o, tiles: worlds.mapChunks(worldId, o.use.map, want), pictures: worlds.mapPictures(worldId, o.use.map, want), want }
    })
  const pictureBytes = (worldId: string) =>
    chunksOf(worldId).flatMap((m) => Object.values(m.pictures).flatMap((l) => Object.values(l))).reduce((n, p) => n + Buffer.from(p.png, 'base64').length, 0)
  assert.ok(map && pictureBytes(world.id) > 0, 'the world’s copy has its pictures')

  const out = path.join(home, 'realm.png')
  portabilityExport({ items: [{ kind: 'world', id: world.id }], includeDependencies: true, format: 'card', splitMode: 'single', protection: 'none', outputPath: out, pictureId: picture.id })
  const card = fs.readFileSync(out)
  const onePicture = Buffer.from(Object.values(Object.values(chunksOf(world.id)[0].pictures)[0])[0].png, 'base64')
  assert.equal(card.includes(onePicture.subarray(60, 400)), false, 'no picture is in the card as it is')
  assert.equal(readableText(card).includes('.picture'), false, 'nor is a file of one named in it')

  const back = await portabilityImport({ source: { path: out }, defaultMode: 'copy' })
  const landed = back.imported.map((e) => e.id).find((e) => e !== world.id && worlds.mapOutlines(e).outlines.length > 0)
  assert.ok(landed, `the world came back: ${JSON.stringify(back)}`)
  const [was] = chunksOf(world.id)
  const [now] = chunksOf(landed)
  assert.deepEqual(Object.values(now.tiles).filter((l) => Object.keys(l).length), Object.values(was.tiles).filter((l) => Object.keys(l).length), 'with the same tiles')
  let count = 0
  for (const [layerId, keys] of Object.entries(now.want)) {
    for (const key of keys) {
      const made = now.pictures[layerId]?.[key]
      assert.ok(made, `${layerId} ${key} has its picture again`)
      const { tilesets, tile } = now.outline.use.instance
      assert.ok(Buffer.from(readPng(Buffer.from(made.png, 'base64')).rgba).equals(Buffer.from(drawChunkPicture(now.tiles[layerId][key] as number[], tilesets, tile).rgba)))
      count++
    }
  }
  assert.equal(count, 4)
  console.log(`World card: ${(card.length / 1024).toFixed(0)} KB, with ${(pictureBytes(world.id) / 1024).toFixed(0)} KB of pictures left out`)
})

test('a map whose tileset is no PNG keeps no pictures, and saves without a fuss', () => {
  const picture = stored('photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))
  const base = completeMapLayer('Land', C, C)
  const { id } = maps.create('Photo', { tile: { w: 16, h: 16 }, tilesets: [sheet(picture.id)], layers: [base] })
  const layer = tileLayersIn(mapSpaces(maps.outline(id)!.map)[0].layers)[0].id
  maps.saveParts({ ...outlineEdit(maps.outline(id)!, maps.outline(id)!.map), parts: { [layer]: { '0,0': new Array(C * C).fill(1) } } })
  assert.deepEqual(maps.chunkPictures(id, { [layer]: ['0,0'] }), {})
})
