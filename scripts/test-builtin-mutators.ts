import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import './support/viteGlob'

await import('../src/shared/mapGen/registerGenerators')
await import('../src/shared/mapGen/mapPartWriter')
for (const sub of ['materials', 'biomes', 'nodes/defs']) {
  const dir = path.resolve('src/shared/mapGen', sub)
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) {
    await import(pathToFileURL(path.join(dir, f)).href)
  }
}

const { blankMap, evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, propertyInputs, seedNumber } = await import('../src/shared/graphTypes')
const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
const { mapGenMaterialRegistry } = await import('../src/shared/extensions/mapGen/materials')
const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')

const RECIPES_DIR = path.resolve('src/shared/mapGen/recipes')

test('every built-in mutate-*.maprecipe has exposed properties and evaluates cleanly on a real map', async () => {
  const files = fs.readdirSync(RECIPES_DIR).filter((f) => f.startsWith('mutate-') && f.endsWith('.maprecipe')).sort()
  assert.ok(files.length >= 8, `expected at least 8 built-in mutators, found ${files.length}`)

  const grass = mapGenMaterialRegistry.get('grass')!.code
  const sea = mapGenMaterialRegistry.get('sea_water')!.code
  const side = 48
  const given = blankMap(side, side, 42)
  const height = new Float32Array(side * side)
  const temperature = new Float32Array(side * side)
  const moisture = new Float32Array(side * side)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = y * side + x
      const d = Math.hypot((x - side / 2) / (side / 2), (y - side / 2) / (side / 2))
      height[i] = Math.max(0, 0.85 - d * 0.75)
      temperature[i] = 0.65
      moisture[i] = 0.55
      given.tiles[i] = height[i] > 0.35 ? grass : sea
    }
  }
  given.channels.height = height
  given.channels.temperature = temperature
  given.channels.moisture = moisture

  for (const file of files) {
    const text = fs.readFileSync(path.join(RECIPES_DIR, file), 'utf8')
    const parsed = parseMapRecipeDsl(text)
    assert.equal(parsed.errors.length, 0, `${file} parse errors: ${parsed.errors.join(', ')}`)
    assert.ok(parsed.recipe, `${file} failed to parse`)
    const graph = parsed.recipe.graph
    assert.ok(propertyInputs(graph).length > 0, `${file} should expose at least one tunable property`)

    const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, {
      width: side,
      height: side,
      seed: seedNumber(graph.seed),
      givenReader: { key: 'test', read: async () => ({ kind: 'map', map: given }) }
    })
    const issues = [...run.nodes.values()].flatMap((r) => r.issues)
    assert.deepEqual(issues, [], `${file} evaluation issues: ${issues.join('; ')}`)
    const out = mapGraphResult(graph, run)
    assert.ok(out && out.map.width === side && out.map.height === side, `${file} should produce a ${side}×${side} output map`)
  }
})
