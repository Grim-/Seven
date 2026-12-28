import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GraphNodeIO, GraphValue } from '../src/shared/graphTypes'

await import('../src/shared/mapGen')
const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
const { gridOf, mixSeed } = await import('../src/shared/graphTypes')

const node = mapNodeRegistry.get('randomize_biome')!
const biome = (id: number): GraphValue => ({ kind: 'biome', id, main: id })

/** Runs the node with `biomes` given (the first on its own pin, the rest added) at a node seed. */
function pick(biomes: GraphValue[], seed: number): GraphValue | undefined {
  const inputs: Record<string, GraphValue> = { a: biomes[0] }
  biomes.slice(1).forEach((b, i) => (inputs[`x${i}`] = b))
  const params: Record<string, unknown> = { $inputs: biomes.slice(1).map((_, i) => `x${i}`) }
  const io = { nodeId: 'n', seed, input: (id: string) => inputs[id], param: (id: string) => params[id] } as unknown as GraphNodeIO
  return (node.evaluate!(io) as { out?: GraphValue }).out
}

test('Randomize Biome outputs one of the biomes it is given, as given', () => {
  const given = [biome(3), biome(5), biome(9)]
  for (let seed = 1; seed < 40; seed++) assert.ok(given.includes(pick(given, seed)!))
})

test('every biome in the list can be picked, and one seed always picks the same', () => {
  const given = [biome(1), biome(2), biome(3), biome(4)]
  const seen = new Set<unknown>()
  for (let seed = 1; seed < 200; seed++) seen.add(pick(given, seed))
  assert.equal(seen.size, 4)
  assert.equal(pick(given, 77), pick(given, 77))
})

test("with no seed of its own the node uses the map's seed; its own seed changes the pick", () => {
  assert.equal(mixSeed(1234, 0), 1234)
  assert.notEqual(mixSeed(1234, 7), 1234)
})

test('with no biomes given it outputs nothing', () => {
  const io = { nodeId: 'n', seed: 1, input: () => undefined, param: () => undefined } as unknown as GraphNodeIO
  assert.deepEqual(node.evaluate!(io), {})
})

test('with Regions wired, each region gets one pick from the list; empty cells stay empty', () => {
  const values = new Float32Array([0, 1, 1, 2, 2, 0, 3, 3])
  const inputs: Record<string, GraphValue> = { a: biome(4), x0: biome(6), shapes: { kind: 'number', lanes: [gridOf(8, 1, values)] } as GraphValue }
  const params: Record<string, unknown> = { $inputs: ['x0'] }
  const io = { nodeId: 'n', seed: 11, input: (id: string) => inputs[id], param: (id: string) => params[id] } as unknown as GraphNodeIO
  const out = (node.evaluate!(io) as unknown as { out: { kind: string; id: { values: Float32Array } } }).out
  const ids = out.id.values
  assert.equal(ids[0], 0)
  assert.equal(ids[5], 0)
  assert.equal(ids[1], ids[2])
  assert.equal(ids[3], ids[4])
  for (const id of [ids[1], ids[3], ids[6]]) assert.ok(id === 4 || id === 6)
})
