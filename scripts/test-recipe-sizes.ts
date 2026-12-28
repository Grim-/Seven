import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MapGraph } from '../src/shared/mapGraphs'

await import('../src/shared/mapGen')
const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
const { mapRecipeRegistry } = await import('../src/shared/extensions/mapGen/recipes')
const { MAP_GRAPH_KIND, evaluateGraph, inlineKey } = await import('../src/shared/graphTypes')
const { graphAtSize } = await import('../src/shared/mapGen/nodes/graph')
const { settingTabs } = await import('../src/renderer/src/components/nodeGraph/settingTabs')

const SIZE = 'size'
interface Made { width: number; height: number; channels: { land?: ArrayLike<number> } }

async function make(graph: MapGraph, side: { width: number; height: number }, seed = 7, extra: object = {}) {
  const run = await evaluateGraph(graph as never, mapNodeRegistry as never, MAP_GRAPH_KIND as never, { ...side, seed, ...extra } as never)
  const out = graph.nodes.find((n) => n.kind === 'map_output')!
  const issues = [...run.nodes].flatMap(([id, n]) => n.issues.map((issue) => `${id}: ${issue}`))
  return { map: (run.nodes.get(out.id)?.outputs.map as unknown as { map: Made } | undefined)?.map, issues }
}

/** Recipes that need something from the user first: a picture, or a map to change. */
const needsInput = (graph: MapGraph) => graph.nodes.some((n) => n.kind === 'map_input' || n.kind === 'image_field')
const recipes = () => mapRecipeRegistry.list().filter((r) => !needsInput(r.graph))
const sized = (kind: string) => mapNodeRegistry.get(kind)?.inputs.find((i) => i.id === SIZE)

test('changing any node\'s Size in any recipe still makes a map', async () => {
  const broken: string[] = []
  for (const recipe of recipes()) {
    const { graph } = recipe
    for (const node of graph.nodes) {
      if (!sized(node.kind) || mapNodeRegistry.get(node.kind)?.isEntry) continue
      const nodes = graph.nodes.map((n) => (n === node ? { ...n, params: { ...n.params, [inlineKey(SIZE)]: [48, 40] } } : n))
      const { map, issues } = await make({ ...graph, nodes } as MapGraph, { width: graph.width, height: graph.height })
      if (!map || issues.length || map.width < Math.min(40, graph.width)) broken.push(`${recipe.id} ${node.id}: ${issues.join('; ') || `${map?.width}x${map?.height}`}`)
    }
  }
  assert.deepEqual(broken, [])
})

test('every number a node starts with is one its control can show', () => {
  const outside: string[] = []
  for (const def of mapNodeRegistry.list())
    for (const input of def.inputs) {
      const start = input.default ?? input.placeholder
      const values = (Array.isArray(start) ? start : [start]).filter((v): v is number => typeof v === 'number')
      const { min = -Infinity, max = Infinity } = input.span ?? {}
      if (values.some((v) => v < min || v > max)) outside.push(`${def.id}.${input.id}: ${values} outside ${min}–${max}`)
      if (input.id === SIZE && !input.span) outside.push(`${def.id}.${input.id} has no span`)
    }
  assert.deepEqual(outside, [])
})

/** The pieces of land of at least `least` cells. */
function islands(map: Made, least: number): number {
  const land = map.channels.land!
  const seen = new Uint8Array(land.length)
  let found = 0
  for (let start = 0; start < land.length; start++) {
    if (seen[start] || land[start] <= 0.5) continue
    const queue = [start]
    seen[start] = 1
    for (let i = 0; i < queue.length; i++) {
      const x = queue[i] % map.width
      for (const at of [x > 0 ? queue[i] - 1 : -1, x < map.width - 1 ? queue[i] + 1 : -1, queue[i] - map.width, queue[i] + map.width]) {
        if (at < 0 || at >= land.length || seen[at] || land[at] <= 0.5) continue
        seen[at] = 1
        queue.push(at)
      }
    }
    if (queue.length >= least) found++
  }
  return found
}

test('an archipelago is several islands with real land, at any size', async () => {
  const { graph } = mapRecipeRegistry.get('builtin:overworld:archipelago')!
  for (const side of [64, 200, 400])
    for (const seed of [1, 2, 3]) {
      const { map } = await make(graphAtSize(graph, { width: side, height: side }), { width: side, height: side }, seed)
      const land = [...Array.from(map!.channels.land!)].filter((v) => v > 0.5).length / side ** 2
      assert.ok(islands(map!, side ** 2 / 1000) >= 3, `${side} seed ${seed}: ${islands(map!, side ** 2 / 1000)} islands`)
      assert.ok(land > 0.1 && land < 0.6, `${side} seed ${seed}: ${Math.round(land * 100)}% land`)
    }
})

test('a draft of a node with its own Size is small and shows the same land', async () => {
  const { graph } = mapRecipeRegistry.get('builtin:overworld:archipelago')!
  const nodes = graph.nodes.map((n) => (n.id === 'n_shaper' ? { ...n, params: { ...n.params, [inlineKey(SIZE)]: [400, 400] } } : n))
  const own = { ...graphAtSize(graph, { width: 400, height: 400 }), nodes } as MapGraph
  const side = { width: 400, height: 400 }
  const draft = (await make(own, side, 7, { maxSide: 100 })).map!
  const full = (await make(own, side)).map!
  assert.deepEqual([draft.width, full.width], [100, 400])
  let same = 0
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) if (draft.channels.land![y * 100 + x] > 0.5 === full.channels.land![(y * 4 + 2) * 400 + x * 4 + 2] > 0.5) same++
  assert.ok(same > 9000, `${same / 100}% alike`)
})

test('a node with many settings shows the common ones first, each setting in one tab', () => {
  for (const def of mapNodeRegistry.list()) {
    const settings = def.inputs.filter((i) => i.section !== undefined)
    const tabs = settingTabs(settings)
    if (!tabs.length) continue
    assert.ok(tabs.length <= 4, def.id)
    assert.deepEqual(tabs.flatMap((t) => t.inputs.map((i) => i.id)).sort(), settings.map((i) => i.id).sort(), def.id)
    if (settings.some((s) => s.common)) assert.ok(tabs[0].inputs.every((i) => i.common), def.id)
  }
  assert.deepEqual(settingTabs([]), [])
})
