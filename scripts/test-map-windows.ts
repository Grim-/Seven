/**
 * A map graph run over part of its map gives, cell for cell, what the run over all of it gives there:
 * `npx tsx --test scripts/test-map-windows.ts`.
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

const { evaluateGraph, graphNeedsHost, graphTakes, inlineKey, MAP_GRAPH_KIND, seedNumber } = await import('../src/shared/graphTypes')
const { mapNodeRegistry, mapRecipeRegistry } = await import('../src/shared/mapGen')
const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
const { KeptGathered, BoundedGraphCache } = await import('../src/shared/mapGen/boundedCache')

type GridArea = import('../src/shared/graphTypes').GridArea
type MapValue = import('../src/shared/graphTypes').MapValue
type MapGraph = import('../src/shared/mapGraphs').MapGraph

const WIDTH = 96
const HEIGHT = 80
/** Parts of the map run alone: whole chunks, a part across chunk edges, a strip along an edge, and one cell. */
const WINDOWS: GridArea[] = [
  { column: 0, row: 0, columns: 32, rows: 32 },
  { column: 32, row: 32, columns: 32, rows: 32 },
  { column: 20, row: 30, columns: 41, rows: 27 },
  { column: 0, row: 70, columns: 96, rows: 10 },
  { column: 95, row: 0, columns: 1, rows: 80 },
  { column: 50, row: 50, columns: 1, rows: 1 }
]
/** How far apart two per-cell floats may be: sums over chunks in another order differ in the last bits. */
const FLOAT_SLACK = 1e-4

/** Runs `graph` over `window` (all of the map when left out), sharing what was gathered when given. */
async function runMap(graph: MapGraph, window: GridArea | undefined, gathered = new KeptGathered()): Promise<MapValue | null> {
  const run = await evaluateGraph(
    graph,
    mapNodeRegistry,
    MAP_GRAPH_KIND,
    { width: WIDTH, height: HEIGHT, seed: seedNumber(graph.seed), ...(window ? { window } : {}) },
    new BoundedGraphCache(),
    gathered
  )
  return mapGraphResult(graph, run)?.map ?? null
}

/** Says where a part's grid differs from the whole's over that part. */
function compareGrid(name: string, whole: ArrayLike<number>, part: ArrayLike<number>, window: GridArea, slack: number): void {
  for (let r = 0; r < window.rows; r++) {
    for (let c = 0; c < window.columns; c++) {
      const want = whole[(window.row + r) * WIDTH + window.column + c]
      const got = part[r * window.columns + c]
      assert.ok(Math.abs(want - got) <= slack, `${name} at ${window.column + c},${window.row + r}: whole ${want}, part ${got}`)
    }
  }
}

/** Checks a part's Map against the whole's over that part: tiles, biomes and categories exactly, channels near enough. */
function compareMap(label: string, whole: MapValue, part: MapValue, window: GridArea): void {
  assert.equal(part.width, window.columns, `${label}: part width`)
  assert.equal(part.height, window.rows, `${label}: part height`)
  compareGrid(`${label} tiles`, whole.tiles, part.tiles, window, 0)
  compareGrid(`${label} biome id`, whole.biome.id, part.biome.id, window, 0)
  compareGrid(`${label} biome main`, whole.biome.main, part.biome.main, window, 0)
  for (const [name, grid] of Object.entries(whole.categories)) compareGrid(`${label} category ${name}`, grid, part.categories[name], window, 0)
  for (const [name, grid] of Object.entries(whole.channels)) {
    assert.ok(part.channels[name], `${label}: channel ${name} missing from the part`)
    compareGrid(`${label} channel ${name}`, grid, part.channels[name], window, FLOAT_SLACK)
  }
}

/** `graph` made at the test size: its starting node's Map Size says how big it is. */
function atTestSize(graph: MapGraph): MapGraph {
  const nodes = graph.nodes.map((n) => (mapNodeRegistry.get(n.kind)?.isEntry ? { ...n, params: { ...n.params, [inlineKey('size')]: [WIDTH, HEIGHT] } } : n))
  return { ...graph, nodes, width: WIDTH, height: HEIGHT, seed: graph.seed || 'windows' }
}

/** Every built-in recipe that makes a map on its own (none that needs the window, none that changes a map), at the test size. */
function recipes(): { id: string; graph: MapGraph }[] {
  return mapRecipeRegistry
    .list()
    .filter((r) => !graphNeedsHost(r.graph, mapNodeRegistry) && !graphTakes(r.graph, mapNodeRegistry))
    .map((r) => ({ id: r.id, graph: atTestSize(r.graph) }))
}

describe('map graphs by window', () => {
  for (const { id, graph } of recipes()) {
    it(`${id}: each part alone matches the whole`, async () => {
      const whole = await runMap(graph, undefined)
      if (!whole) return
      for (const window of WINDOWS) {
        const part = await runMap(graph, window)
        assert.ok(part, `${id}: no Map over ${JSON.stringify(window)}`)
        compareMap(`${id} ${window.column},${window.row} ${window.columns}x${window.rows}`, whole, part, window)
      }
    })

    it(`${id}: parts sharing what was gathered match the whole`, async () => {
      const whole = await runMap(graph, undefined)
      if (!whole) return
      const gathered = new KeptGathered()
      for (const window of WINDOWS) {
        const part = await runMap(graph, window, gathered)
        assert.ok(part, `${id}: no Map over ${JSON.stringify(window)}`)
        compareMap(`${id} shared ${window.column},${window.row}`, whole, part, window)
        gathered.settle()
      }
    })
  }
})
