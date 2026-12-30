/**
 * Pictures in map graphs: as a property, over the whole map or at a Size of their own, made a part at a time, applied and
 * stamped onto a real store in a temp folder, and graphs from before the picture was an input brought forward:
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-image-properties.ts`.
 */
import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-image-properties-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { maps } = await import('../src/engine/maps/store')
const { mapGraphStore } = await import('../src/engine/mapGraphs/store')
const { applyGraph } = await import('../src/engine/mapGraphs/applyGraph')
const { withSuppliedPictures } = await import('../src/engine/mapGraphs/host')
const { pendingConversions, runConversions } = await import('../src/engine/conversions')
const { wholeOf } = await import('./support/storedMaps')
const { completeMapLayer, mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { tileAt } = await import('../src/shared/mapLayers/tileGrid')
const { evaluateGraph, formatMapRecipeDsl, imageValue, MAP_GRAPH_KIND, parseMapRecipeDsl, propertyTypes } = await import('../src/shared/graphTypes')
const { mapNodeRegistry, mapRecipeRegistry } = await import('../src/shared/mapGen')
const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
const { registerMapGraph } = await import('../src/shared/mapGen/nodes/library')
const { picturesIn } = await import('../src/shared/mapGen/pictures')
const { validateMapGraphReferences } = await import('../src/shared/mapGen/validateRefs')

type MapGraph = import('../src/shared/mapGraphs').MapGraph
type GraphEdgeDoc = MapGraph['edges'][number]
type GridArea = import('../src/shared/graphTypes').GridArea

after(() => fs.rmSync(home, { recursive: true, force: true }))

/** A PNG `side` pixels a side, white where `on` says and black elsewhere, as base64. */
function png(side: number, on: (x: number, y: number) => boolean): string {
  const rows = Buffer.alloc(side * (side + 1))
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) rows[y * (side + 1) + 1 + x] = on(x, y) ? 255 : 0
  const chunk = (name: string, body: Buffer) => {
    const named = Buffer.concat([Buffer.from(name), body])
    const out = Buffer.alloc(named.length + 8)
    out.writeUInt32BE(body.length, 0)
    named.copy(out, 4)
    out.writeUInt32BE(crc32(named), named.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(side, 0)
  head.writeUInt32BE(side, 4)
  head[8] = 8
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64')
}

/** Much bigger than the maps made from it, and white only in its lower right quarter: its corner alone is all black. */
const PICTURES = { quarter: png(800, (x, y) => x >= 400 && y >= 400), full: png(8, () => true) }
const WIDTH = 200
const HEIGHT = 160

const wire = (from: string, to: string): GraphEdgeDoc => {
  const [fromNodeId, fromPort] = from.split('.')
  const [toNodeId, toPort] = to.split('.')
  return { id: `${from}>${to}`, fromNodeId, fromPort, toNodeId, toPort }
}
const at = { x: 0, y: 0 }

/** Snow where the picture is white, sand elsewhere; the picture is a property. */
const pictureGraph = (image: Record<string, unknown> = {}, id = 'picture-graph'): MapGraph => ({
  id,
  name: 'Picture graph',
  width: WIDTH,
  height: HEIGHT,
  seed: 'picture',
  properties: [{ id: 'pic', name: 'Picture', type: 'image', value: 'quarter', exposed: true }],
  nodes: [
    { id: 'root', kind: 'root', params: { 'inline:size': [WIDTH, HEIGHT] }, ...at },
    { id: 'pic', kind: 'value_image', params: { $property: 'pic' }, ...at },
    { id: 'img', kind: 'image_field', params: image, ...at },
    { id: 'fill', kind: 'fill_map', params: { 'inline:fill': 'snow', 'inline:outside': 'sand' }, ...at },
    { id: 'out', kind: 'map_output', params: { layerName: 'Land' }, ...at }
  ],
  edges: [wire('root.out', 'fill.in'), wire('pic.value', 'img.image'), wire('img.brightness', 'fill.mask'), wire('fill.out', 'out.map')]
})

async function made(graph: MapGraph, options: { window?: GridArea; maxSide?: number; picture?: string } = {}) {
  const { picture, ...env } = options
  const run = await withSuppliedPictures(PICTURES, () =>
    evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: graph.width, height: graph.height, seed: 1, ...env, ...(picture ? { inputs: { pic: imageValue(picture) } } : {}) })
  )
  assert.deepEqual([...run.nodes.values()].flatMap((n) => n.issues), [])
  const result = mapGraphResult(graph, run)
  assert.ok(result, 'it gives a Map')
  return result.map
}

test('an image can be a property, and its picture (or the one the graph is given) reaches the Image node', async () => {
  assert.ok(propertyTypes(mapNodeRegistry.list()).some((t) => (typeof t === 'string' ? t : (t as { id: string }).id) === 'image'), 'Image is offered as a property type')
  const own = await made(pictureGraph())
  assert.notEqual(own.biome.main[0], own.biome.main[own.biome.main.length - 1])
  const given = await made(pictureGraph(), { picture: 'full' })
  assert.equal(new Set(given.biome.main).size, 1, 'the all-white picture covers the map')
})

test('with no Size a picture covers the whole map, in a draft and in full', async () => {
  for (const [label, map] of [['full', await made(pictureGraph())], ['draft', await made(pictureGraph(), { maxSide: 100 })]] as const) {
    const cell = (x: number, y: number) => map.biome.main[Math.floor(y * map.height) * map.width + Math.floor(x * map.width)]
    assert.equal(cell(0.25, 0.25), cell(0.75, 0.25), label)
    assert.equal(cell(0.25, 0.25), cell(0.25, 0.75), label)
    assert.notEqual(cell(0.25, 0.25), cell(0.75, 0.75), `${label}: the lower right quarter shows`)
  }
})

const PARTS: GridArea[] = [
  { column: 0, row: 0, columns: 128, rows: 128 },
  { column: 128, row: 0, columns: 72, rows: 128 },
  { column: 0, row: 128, columns: 128, rows: 32 },
  { column: 128, row: 128, columns: 72, rows: 32 },
  { column: 90, row: 70, columns: 31, rows: 17 }
]
const SIZES: [string, Record<string, unknown>][] = [
  ['no Size', {}],
  ['no Size, repeated', { 'inline:repeat': 3 }],
  ['a Size past the map', { 'inline:size': [260, 230] }],
  ['a Size inside the map', { 'inline:size': [150, 100] }]
]
for (const [label, image] of SIZES) {
  test(`${label}: a map made a part at a time matches the map made whole`, async () => {
    const graph = pictureGraph(image)
    const whole = await made(graph)
    for (const window of PARTS) {
      const part = await made(graph, { window })
      assert.deepEqual([part.width, part.height], [window.columns, window.rows])
      for (let r = 0; r < window.rows; r++)
        for (let c = 0; c < window.columns; c++)
          assert.equal(part.biome.main[r * window.columns + c], whole.biome.main[(window.row + r) * WIDTH + window.column + c], `${window.column + c},${window.row + r}`)
    }
  })
}

test('a picture placed as a stamp keeps its own size, whichever part is made', async () => {
  const graph = pictureGraph({ 'inline:size': [60, 60] })
  graph.nodes = graph.nodes.map((n) => (n.id === 'fill' ? { id: 'fill', kind: 'stamp_apply', params: { 'inline:fill': 'snow' }, ...at } : n))
  graph.edges = [wire('root.out', 'fill.base'), wire('pic.value', 'img.image'), wire('img.brightness', 'fill.mask'), wire('fill.map', 'out.map')]
  const whole = await made(graph)
  assert.ok(whole.biome.main.some((code) => code !== whole.biome.main[0]), 'the stamp shows')
  for (const window of PARTS) {
    const part = await made(graph, { window })
    for (let i = 0; i < part.biome.main.length; i++) {
      const cell = (window.row + Math.floor(i / window.columns)) * WIDTH + window.column + (i % window.columns)
      assert.equal(part.biome.main[i], whole.biome.main[cell], `cell ${cell}`)
    }
  }
})

test('Apply, Apply and clear, and Stamp all put the picture on the map as the graph makes it', async () => {
  const graph = pictureGraph()
  const layer = completeMapLayer('Land', WIDTH, HEIGHT)
  const { id } = maps.create('Pictured', { tile: { w: 32, h: 32 }, layers: [layer] })
  const target = { kind: 'blueprint', map: id } as const
  const showsAt = (left: number, top: number, label: string) => {
    const space = mapSpaces(wholeOf(maps.read(id)!)).find((l) => l.id === layer.id)
    assert.ok(space, label)
    const ground = tileLayersIn(space.layers)[0]
    const tile = (x: number, y: number) => tileAt(ground, left + x, top + y)
    assert.ok(tile(50, 40) && tile(150, 120), `${label}: painted`)
    // Away from the seam each side is one terrain; its tiles may vary, so the two sides must share none.
    const seen = (x0: number, y0: number) => new Set(Array.from({ length: 400 }, (_, i) => tile(x0 + (i % 20), y0 + Math.floor(i / 20))))
    const white = seen(140, 110)
    for (const [x, y] of [[30, 30], [140, 30], [30, 110], [70, 125]]) for (const t of seen(x, y)) assert.ok(!white.has(t), `${label}: ${x},${y} is outside the white quarter`)
  }
  await applyGraph({ target, graph, pictures: PICTURES, into: layer.id, label: 'Apply' })
  showsAt(0, 0, 'Apply')
  await applyGraph({ target, graph, pictures: PICTURES, into: layer.id, clear: true, label: 'Apply and clear' })
  showsAt(0, 0, 'Apply and clear')
  await applyGraph({ target, graph, pictures: PICTURES, into: layer.id, at: { column: 230, row: 45 }, label: 'Stamp' })
  showsAt(230, 45, 'Stamp')
})

test('every picture a graph can read is found, those of its subgraphs included', () => {
  registerMapGraph({ id: 'inner-pictures', label: 'Inner', description: '', group: '', graph: pictureGraph({ 'inline:image': 'inner' }, 'inner-pictures') })
  const outer = pictureGraph({ 'inline:image': 'full' })
  outer.nodes.push({ id: 'sub', kind: 'subgraph', params: { graph: 'inner-pictures', 'inline:pic': 'given' }, ...at })
  assert.deepEqual(picturesIn(outer).sort(), ['full', 'given', 'inner', 'quarter'])
})

test('an Image node only asks for a picture when none is picked or wired in', () => {
  const issues = (graph: MapGraph) => validateMapGraphReferences(graph, (id) => id !== 'gone').filter((i) => i.kind === 'image')
  const alone = (params: Record<string, unknown>): MapGraph => ({ ...pictureGraph(params), edges: [] })
  assert.equal(issues(pictureGraph()).length, 0)
  assert.equal(issues(alone({})).length, 1)
  assert.equal(issues(alone({ 'inline:image': 'full' })).length, 0)
  assert.equal(issues(alone({ 'inline:image': 'gone' })).length, 1)
})

test('recipe text keeps an image property, and the built-in picture recipe has one', () => {
  const parsed = parseMapRecipeDsl(formatMapRecipeDsl(pictureGraph(), mapNodeRegistry), mapNodeRegistry)
  assert.ok(parsed.recipe, 'it reads back')
  const [property] = parsed.recipe.graph.properties ?? []
  assert.deepEqual([property?.type, property?.value, property?.exposed], ['image', 'quarter', true])
  const island = mapRecipeRegistry.list().find((r) => r.id === 'builtin:basic:image-island')?.graph
  const picture = island?.properties?.find((p) => p.type === 'image')
  assert.ok(island && picture?.exposed, 'its picture is a setting of the recipe')
  assert.ok(island.edges.some((e) => e.toNodeId === 'n_image' && e.toPort === 'image'))
  assert.equal(island.edges.length, 10, 'every wire of it is read')
})

test('a stored graph whose Image node kept its picture as a setting is brought forward when asked', async () => {
  const old = pictureGraph({ image: 'full' }, 'old-pictures')
  old.edges = old.edges.filter((e) => e.toPort !== 'image')
  mapGraphStore.save(old)
  const found = pendingConversions().find((p) => p.id === 'map-graph-image-pictures-to-inputs')
  assert.ok(found, 'it is offered')
  await runConversions([found.id])
  const params = mapGraphStore.get('old-pictures')?.nodes.find((n) => n.id === 'img')?.params
  assert.deepEqual(params, { 'inline:image': 'full' })
  assert.ok(!pendingConversions().some((p) => p.id === found.id), 'nothing is left to move')
})
