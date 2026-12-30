import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GraphProperty } from '../src/shared/graphTypes'
import type { MapGraph } from '../src/shared/mapGraphs'

const { mapNodeRegistry } = await import('../src/shared/mapGen')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { mapRecipeRegistry } = await import('../src/shared/extensions/mapGen/recipes')
const { MAP_GRAPH_KIND, evaluateGraph, graphTakes, withPropertyValues } = await import('../src/shared/graphTypes')
const { formatGraphProperty, parseGraphProperty } = await import('../src/shared/graphTypes/mapRecipeDsl')
const { graphAtSize } = await import('../src/shared/mapGen/nodes/graph')
type Ran = Awaited<ReturnType<typeof evaluateGraph>>

/** Pictures come from the user, so what depends on one can't be run here. */
const needsPicture = (graph: MapGraph) => graph.nodes.some((n) => n.kind === 'image_field')
const recipes = mapRecipeRegistry.list().filter((r) => mapRecipeRegistry.ownerOf(r.id) === 'builtin')
const blocks = recipes.filter((r) => r.category === 'Building Blocks')

const outOf = (graph: MapGraph, run: Ran) => run.nodes.get(graph.nodes.find((n) => n.kind === 'map_output')!.id)?.outputs
const issuesOf = (run: Ran) => [...run.nodes].flatMap(([id, n]) => n.issues.map((issue) => `${id}: ${issue}`))
const tilesOf = (graph: MapGraph, run: Ran): Uint16Array | undefined => (outOf(graph, run)?.map as unknown as { map: { tiles: Uint16Array } } | undefined)?.map.tiles

const changesMap = (graph: MapGraph) => Boolean(graphTakes(graph as never, mapNodeRegistry as never))

/** The maps the changing recipes are given: a whole made one with sea, rivers and hills, and it with snow, ice and grass painted on its land. */
interface Painted { map: { tiles: Uint16Array; biome: { id: Uint16Array; main: Uint16Array }; width: number } }
const made = graphAtSize(mapRecipeRegistry.get('builtin:overworld:stamped')!.graph as MapGraph, { width: 96, height: 96 })
const madeRun = await run(made, 7)
const plainMap = outOf(made, madeRun)!.map as unknown as Painted
const painted = structuredClone(plainMap)
const paints = ['snow', 'ice', 'grass'].map((id) => mapGenMaterialRegistry.get(id)!.code)
painted.map.tiles.forEach((tile, i) => {
  const column = i % painted.map.width
  if (mapGenMaterialRegistry.list().find((m) => m.code === tile)?.tags.includes('liquid')) return
  const code = paints[Math.floor((column * paints.length) / painted.map.width)]
  painted.map.tiles[i] = painted.map.biome.main[i] = code
  painted.map.biome.id[i] = 0
})

async function run(graph: MapGraph, seed: number, given: Painted | null = null): Promise<Ran> {
  const side = given ? { width: made.width, height: made.height } : { width: graph.width, height: graph.height }
  return evaluateGraph(graph as never, mapNodeRegistry as never, MAP_GRAPH_KIND as never, { ...side, seed, ...(given ? { given: { value: given, hash: 'given' } } : {}) } as never)
}

/** What a map shows: its tiles and landmarks. */
const seen = (graph: MapGraph, ran: Ran) => {
  const anchors = (outOf(graph, ran)?.anchors as unknown as { lanes: { values?: ArrayLike<number> }[] } | undefined)?.lanes[0]?.values
  return `${tilesOf(graph, ran)?.join() ?? 'none'}|${anchors ? Array.from(anchors).join() : ''}`
}

/** Other values to try for a setting: far enough from its own to show. */
function others(p: GraphProperty): unknown[] {
  if (p.type === 'bool') return [!p.value]
  if (p.type === 'tile') return ['basalt', 'mud']
  if (p.type === 'biome') return ['jungle', 'volcanic']
  const { min, max } = p.span!
  if (p.type === 'vec2') return [[max, max], [min, min], [(min + max) / 2, (min + max) / 2]]
  const ends = [max, min, (min + max) / 2]
  return p.type === 'int' ? ends.map(Math.round) : ends
}

test('every recipe has settings, each with a section, a value and a wire', () => {
  const wrong: string[] = []
  for (const { id, graph } of recipes) {
    const shown = (graph.properties ?? []).filter((p) => p.exposed)
    if (!shown.length) wrong.push(`${id}: no settings`)
    for (const p of shown) {
      const nodes = graph.nodes.filter((n) => n.params.$property === p.id)
      if (!p.section || p.value === undefined) wrong.push(`${id} ${p.id}: no section or value`)
      if (['float', 'int', 'vec2'].includes(p.type) && !p.span) wrong.push(`${id} ${p.id}: no range`)
      if (!nodes.some((n) => graph.edges.some((e) => e.fromNodeId === n.id))) wrong.push(`${id} ${p.id}: goes nowhere`)
    }
    const known = new Set(graph.nodes.map((n) => n.id))
    for (const e of graph.edges) if (!known.has(e.fromNodeId) || !known.has(e.toNodeId)) wrong.push(`${id}: a wire to a missing node`)
  }
  assert.deepEqual(wrong, [])
})

test('every setting of every recipe changes what it makes, with no node reporting a problem', async () => {
  const wrong: string[] = []
  for (const { id, graph } of recipes.filter((r) => !needsPicture(r.graph as MapGraph)) as { id: string; graph: MapGraph }[]) {
    const shown = (graph.properties ?? []).filter((x) => x.exposed)
    // Some settings only count with a switch on (or off), or an amount part way, so each is tried with the others as they are, then switches turned over, then amounts halfway.
    const turned = Object.fromEntries(shown.filter((p) => p.type === 'bool').map((p) => [p.id, !p.value]))
    const halfway = Object.fromEntries(shown.filter((p) => p.type === 'float').map((p) => [p.id, (p.span!.min + p.span!.max) / 2]))
    const starts = [{}, turned, halfway].filter((s, i) => !i || Object.keys(s).length)
    const maps = changesMap(graph) ? [plainMap, painted] : [null]
    const tries = [7, 21, 40, 3, 11].flatMap((seed) => maps.flatMap((given) => starts.map((start) => ({ seed, given, start }))))
    const plain = new Map<number, string>()
    const make = async (at: (typeof tries)[number], values: object) => {
      const set = withPropertyValues(graph as never, { ...at.start, ...values }) as unknown as MapGraph
      const ran = await run(set, at.seed, at.given)
      const issues = issuesOf(ran)
      if (issues.length || !tilesOf(set, ran)) wrong.push(`${id} ${JSON.stringify(values)}: ${issues.join('; ') || 'no map'}`)
      return seen(set, ran)
    }
    for (const p of shown) {
      let shows = false
      for (const [i, at] of tries.entries()) {
        if (!plain.has(i)) plain.set(i, await make(at, {}))
        for (const value of others(p)) if (!shows) shows = (await make(at, { [p.id]: p.type === 'bool' && p.id in at.start ? p.value : value })) !== plain.get(i)
        if (shows) break
      }
      if (!shows) wrong.push(`${id} ${p.id}: changes nothing`)
    }
  }
  assert.deepEqual([...new Set(wrong)], [])
})

test('a setting with brackets and quotes in its name or hint keeps everything when written and read back', () => {
  for (const [type, value, span] of [['int', 4, { min: 1, max: 9, step: 1 }], ['vec2', [2, 5], { min: 1, max: 10, step: 1 }], ['tile', 'grass', undefined]] as const) {
    const property = { id: 'p', type, name: 'Size (tiles)', value, ...(span ? { span } : {}), section: 'Shape (outer)', hint: 'Most spots (a boss, a "shrine") :) or (', exposed: true }
    const { id, type: readType, name, value: readValue, span: readSpan, section, hint, exposed } = parseGraphProperty(formatGraphProperty(property as unknown as GraphProperty))
    assert.deepEqual({ id, type: readType, name, value: readValue, ...(readSpan ? { span: readSpan } : {}), section, hint, exposed }, property)
  }
  assert.equal(parseGraphProperty('p = int name="No value (yet)"').name, 'No value (yet)')
  assert.throws(() => parseGraphProperty('p = int(value=4 name="Open"'), /Unclosed/)
})

test('a piece to stamp leaves the corners around it Empty, and lands on the map', async () => {
  for (const { id, graph } of blocks.filter((r) => !changesMap(r.graph as MapGraph)) as { id: string; graph: MapGraph }[])
    for (const seed of [7, 21, 40]) {
      const tiles = tilesOf(graph, await run(graph, seed))!
      const { width: w, height: h } = graph
      const share = tiles.filter((t) => t !== 0).length / tiles.length
      // A piece that fills its whole square (a maze) has no corners to leave.
      if (share < 1) assert.deepEqual([tiles[0], tiles[w - 1], tiles[(h - 1) * w], tiles[w * h - 1]], [0, 0, 0, 0], `${id} seed ${seed}`)
      assert.ok(share > 0.1, `${id} seed ${seed}: covers ${Math.round(share * 100)}%`)
    }
})

test('a change to a map changes some of it and leaves the rest as it was', async () => {
  const before = tilesOf(made, madeRun)!
  for (const { id, graph } of blocks.filter((r) => changesMap(r.graph as MapGraph)) as { id: string; graph: MapGraph }[]) {
    const after = tilesOf(graph, await run(graph, 7, plainMap))!
    const changed = after.filter((t, i) => t !== before[i]).length / after.length
    assert.ok(changed > 0.005 && changed < 0.7, `${id} changes ${Math.round(changed * 1000) / 10}% of the map`)
  }
})
