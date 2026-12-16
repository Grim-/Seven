/**
 * Values through the resolver and a headless graph run: `npx tsx scripts/test-graph-values.ts`.
 * Exits 1 on any mismatch.
 */
import { registerMapGenBiome, registerMapGenMaterial } from '../src/shared/extensions/mapGen/materials'
import { ExtensionRegistry } from '../src/shared/extensions/registry'
import {
  bindBiome,
  blankMap,
  cloneMap,
  compAt,
  convertWire,
  evaluateGraph,
  gridOf,
  inlineKey,
  isGrid,
  mathOver,
  numberValue,
  rampKey,
  rederiveTiles,
  valuePart,
  valueParts,
  type Comp,
  type ConvertContext,
  type GraphNodeDef,
  type GraphValue,
  type PortType
} from '../src/shared/graphTypes'

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

const C: [number, number, number, number] = [0, 0, 0, 1]
registerMapGenMaterial({ id: 'empty', label: 'Empty', description: '', tags: [], match: [], code: 0, color: [0, 0, 0, 0] })
registerMapGenMaterial({ id: 'sea', label: 'Sea', description: '', tags: [], match: [], code: 1, color: C })
registerMapGenMaterial({ id: 'lava', label: 'Lava', description: '', tags: [], match: [], code: 7, color: [0.9, 0.3, 0.1, 1], heat: 1 })
registerMapGenMaterial({ id: 'grass', label: 'Grass', description: '', tags: ['walkable'], match: [], code: 13, color: C })
registerMapGenMaterial({ id: 'snow', label: 'Snow', description: '', tags: ['walkable'], match: [], code: 23, color: C })
registerMapGenMaterial({ id: 'ice', label: 'Ice', description: '', tags: ['walkable'], match: [], code: 25, color: C })
registerMapGenBiome({ id: 'none', label: 'None', description: '', edge: 'empty', code: 0, rules: [{ id: 'ground', label: 'Ground', material: 'empty', when: [] }] })
registerMapGenBiome({
  id: 'frost',
  label: 'Frost',
  description: '',
  edge: 'empty',
  code: 3,
  rules: [
    { id: 'frozen', label: 'Frozen water', material: 'ice', when: [{ field: 'water', gte: 0.5 }, { field: 'temperature', lte: 0.2 }] },
    { id: 'water', label: 'Water', material: 'sea', when: [{ field: 'water', gte: 0.5 }] },
    { id: 'cold', label: 'Cold', material: 'snow', when: [{ field: 'temperature', lte: 0.3 }] },
    { id: 'ground', label: 'Ground', material: 'grass', when: [] }
  ]
})

const W = 4
const H = 1
const ctx = (over: Partial<ConvertContext> = {}): ConvertContext => ({ width: W, height: H, map: null, ramp: null, issues: [], ...over })
const row = (...vs: number[]) => gridOf(W, H, Float32Array.from(vs))
const cells = (comp: Comp) => Array.from({ length: W * H }, (_, i) => compAt(comp, i, W))
const conv = (value: GraphValue, to: PortType, c = ctx()) => {
  const r = convertWire(value, to, c)
  if ('reason' in r) throw new Error(r.reason)
  return r.value
}
const codes = (v: GraphValue) => (v.kind === 'tile' ? cells(v.code) : v.kind === 'biome' ? cells(v.id) : [])
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// A frosty map: water in cells 0–1, temperature 0.1 / 0.5 / 0.25 / 0.9.
const frosty = blankMap(W, H, 1)
frosty.channels.water = Float32Array.from([1, 1, 0, 0])
frosty.channels.temperature = Float32Array.from([0.1, 0.5, 0.25, 0.9])
frosty.primary = 'temperature'
frosty.biome.id.fill(3)
const frostyMap = rederiveTiles(frosty)

// Float → Tile, Ramp: a gradient spreads over the stops, never just 0 / 1.
{
  const c = ctx({ ramp: { stops: [{ at: 0, code: 1 }, { at: 0.5, code: 7 }, { at: 0.75, code: 13 }] } })
  const got = codes(conv(numberValue('float', [row(0, 0.4, 0.6, 0.9)]), { type: 'tile', rank: 'field' }, c))
  check('ramp: gradient → sea, sea, lava, grass', same(got, [1, 1, 7, 13]), got)
}
{
  const c = ctx()
  conv(numberValue('float', [0.5]), { type: 'tile', rank: 'value' }, c)
  check('ramp with no stops is said', c.issues.length === 1, c.issues)
}
// Int → Tile, Code.
{
  const c = ctx()
  const got = codes(conv(numberValue('int', [row(7, 0, 99, 13)]), { type: 'tile', rank: 'field' }, c))
  check('code: 7 0 99 13 → lava, empty, empty, grass', same(got, [7, 0, 0, 13]), got)
  check('unknown code is said', c.issues.some((m) => m.startsWith('1 cell')), c.issues)
}
// Float into a Code port is rounded.
{
  const got = codes(conv(numberValue('float', [6.6]), { type: 'tile', rank: 'value', mode: 'code' }))
  check('float 6.6 in Code mode → lava', same(got, [7, 7, 7, 7]), got)
}
// Float → Biome directly, by its code.
{
  const v = conv(numberValue('int', [3]), { type: 'biome', rank: 'value' })
  check('int 3 → Frost biome, main Tile grass', v.kind === 'biome' && v.id === 3 && v.main === 13, v)
}
// Biome Ramp: the Float is read as the Biome's temperature.
{
  const c = ctx({ map: frostyMap, ramp: { biome: 3, channel: 'temperature' } })
  const got = codes(conv(numberValue('float', [row(0.1, 0.1, 0.25, 0.9)]), { type: 'tile', rank: 'field' }, c))
  check('biome ramp on temperature → ice, ice, snow, grass', same(got, [25, 25, 23, 13]), got)
}
// Tile → numbers and parts.
{
  const lava: GraphValue = { kind: 'tile', code: 7 }
  const f = conv(lava, { type: 'float', rank: 'value' })
  check('Tile → Float is its code', f.kind === 'number' && f.lanes[0] === 7, f)
  const heat = valuePart(lava, 'heat')
  check('Tile heat part', heat?.kind === 'number' && heat.lanes[0] === 1, heat)
  const color = valuePart(lava, 'color')
  check('Tile color part is a Color', color?.kind === 'number' && color.type === 'color' && same(color.lanes, [0.9, 0.3, 0.1, 1]), color)
  const walk = valuePart({ kind: 'tile', code: row(7, 13, 0, 25) }, 'walkable')
  check('walkable per cell', walk?.kind === 'number' && same(cells(walk.lanes[0]), [0, 1, 0, 1]), walk)
}
// Tile → Biome promotion, then per cell it is that Tile.
{
  const b = conv({ kind: 'tile', code: 7 }, { type: 'biome', rank: 'value' })
  check('Tile → Biome: id 0, main lava', b.kind === 'biome' && b.id === 0 && b.main === 7, b)
  const t = conv(b, { type: 'tile', rank: 'field' }, ctx({ map: frostyMap }))
  check('…and per cell it stays lava', same(codes(t), [7, 7, 7, 7]), codes(t))
}
// Biome → Tile per cell reads the map's channels.
{
  const t = conv({ kind: 'biome', id: 3, main: 13 }, { type: 'tile', rank: 'any' }, ctx({ map: frostyMap }))
  check('Frost per cell → ice, sea, snow, grass', same(codes(t), [25, 1, 23, 13]), codes(t))
  const main = conv({ kind: 'biome', id: 3, main: 13 }, { type: 'tile', rank: 'value' })
  check('Frost into a single Tile port → its main Tile', main.kind === 'tile' && main.code === 13, main)
  const parts = valueParts({ kind: 'biome', id: 3, main: 13 }).map((p) => p.id)
  check('Biome unfolds into id, main and its rules', same(parts, ['id', 'main', 'rule:frozen', 'rule:water', 'rule:cold', 'rule:ground']), parts)
}
// Shapes.
{
  const two = numberValue('float', [row(1, 0, 1, 1)])
  const s = conv(two, { type: 'shapes', rank: 'value' })
  check('two areas → two shapes', s.kind === 'shapes' && s.shapes.items.length === 2, s.kind === 'shapes' ? s.shapes.items : s)
  const n = conv(s, { type: 'int', rank: 'field' })
  check('shape numbers per cell', n.kind === 'number' && same(cells(n.lanes[0]), [1, 0, 2, 2]), n)
}
// Map parts and whole-map wiring.
{
  const m: GraphValue = { kind: 'map', map: frostyMap }
  const f = conv(m, { type: 'float', rank: 'field' })
  check('Map → Float per cell is its main channel', f.kind === 'number' && same(cells(f.lanes[0]).map((v) => +v.toFixed(2)), [0.1, 0.5, 0.25, 0.9]), f)
  const t = conv(m, { type: 'tile', rank: 'any' })
  check("Map → Tile is the Map's tiles", same(codes(t), [25, 1, 23, 13]), codes(t))
  const ids = valueParts(m).map((p) => p.id)
  check('Map unfolds into channels, tiles, biome', same(ids, ['water', 'temperature', 'tiles', 'biome']), ids)
}
// Re-deriving: colder channels refreeze biome cells; a Tile promoted to a constant Biome keeps its tile.
{
  const warm = cloneMap(frostyMap)
  warm.biome.id[3] = 0
  warm.biome.main[3] = 7
  warm.channels.temperature = Float32Array.from([0.05, 0.05, 0.05, 0.05])
  const got = Array.from(rederiveTiles(warm).tiles)
  check('cold snap: water freezes, constant lava stays', same(got, [25, 25, 23, 7]), got)
}

// A headless graph: Map → its temperature part → Subtract → written back, then Stamp lava where a mask is on.
const nodes = new ExtensionRegistry<GraphNodeDef>('testNodes')
nodes.register({
  id: 'source',
  label: 'Source',
  inputs: [],
  outputs: [{ id: 'map', label: 'Map', type: { type: 'map', rank: 'value' } }],
  evaluate: () => ({ map: { kind: 'map', map: frostyMap } })
})
nodes.register({
  id: 'subtract',
  label: 'Subtract',
  inputs: [
    { id: 'a', label: 'A', type: { type: 'poly', rank: 'any' } },
    { id: 'b', label: 'B', type: { type: 'poly', rank: 'any' }, default: numberValue('float', [0]) }
  ],
  outputs: [{ id: 'out', label: 'Out', type: { type: 'poly', rank: 'any' } }],
  evaluate(io): Record<string, GraphValue> {
    const a = io.input('a')
    const b = io.input('b')
    const bAt = (i: number) => (b?.kind === 'number' ? compAt(b.lanes[0], i, io.width) : 0)
    if (a?.kind === 'map') {
      const map = cloneMap(a.map)
      for (const ch of Object.values(map.channels)) for (let i = 0; i < ch.length; i++) ch[i] -= bAt(i)
      return { out: { kind: 'map', map: rederiveTiles(map) } }
    }
    if (a?.kind === 'number') {
      const lane = a.lanes[0]
      const vals = Float32Array.from({ length: io.width * io.height }, (_, i) => compAt(lane, i, io.width) - bAt(i))
      return { out: numberValue('float', [gridOf(io.width, io.height, vals)]) }
    }
    return {}
  }
})
nodes.register({
  id: 'stamp',
  label: 'Stamp Tile',
  inputs: [
    { id: 'map', label: 'Map', type: { type: 'map', rank: 'value' } },
    { id: 'mask', label: 'Where', type: { type: 'bool', rank: 'field' } },
    { id: 'tile', label: 'Tile', type: { type: 'tile', rank: 'any' } }
  ],
  outputs: [{ id: 'map', label: 'Map', type: { type: 'map', rank: 'value' } }],
  evaluate(io): Record<string, GraphValue> {
    const m = io.input('map')
    const mask = io.input('mask')
    const tile = io.input('tile')
    if (m?.kind !== 'map' || mask?.kind !== 'number' || tile?.kind !== 'tile') return {}
    const map = bindBiome(m.map, { id: 0, main: tile.code }, (i) => compAt(mask.lanes[0], i, m.map.width) > 0)
    return { map: { kind: 'map', map } }
  }
})

{
  const run = await evaluateGraph(
    {
      nodes: [
        { id: 'src', kind: 'source', params: {} },
        { id: 'cold', kind: 'subtract', params: { [inlineKey('b')]: 0.35 } },
        { id: 'mask', kind: 'subtract', params: { [inlineKey('b')]: 0.6 } },
        { id: 'lava', kind: 'stamp', params: { [inlineKey('tile')]: 7 } },
        { id: 'ramped', kind: 'stamp', params: { [rampKey('tile')]: { stops: [{ at: 0, code: 1 }, { at: 0.5, code: 13 }] } } },
        { id: 'bad', kind: 'subtract', params: {} },
        { id: 'lonely', kind: 'stamp', params: {} }
      ],
      edges: [
        { id: 'e1', fromNodeId: 'src', fromPort: 'map', toNodeId: 'cold', toPort: 'a' },
        { id: 'e2', fromNodeId: 'src', fromPort: 'map.temperature', toNodeId: 'mask', toPort: 'a' },
        { id: 'e3', fromNodeId: 'cold', fromPort: 'out', toNodeId: 'lava', toPort: 'map' },
        { id: 'e4', fromNodeId: 'mask', fromPort: 'out', toNodeId: 'lava', toPort: 'mask' },
        { id: 'e5', fromNodeId: 'src', fromPort: 'map', toNodeId: 'ramped', toPort: 'map' },
        { id: 'e6', fromNodeId: 'src', fromPort: 'map.water', toNodeId: 'ramped', toPort: 'mask' },
        { id: 'e7', fromNodeId: 'src', fromPort: 'map.temperature', toNodeId: 'ramped', toPort: 'tile' },
        { id: 'e8', fromNodeId: 'src', fromPort: 'map.biome', toNodeId: 'bad', toPort: 'a' },
        { id: 'e9', fromNodeId: 'src', fromPort: 'map.shapes:rooms', toNodeId: 'bad', toPort: 'b' }
      ]
    },
    nodes,
    { width: W, height: H, seed: 1 }
  )
  const outputsOf = (id: string) => run.nodes.get(id)?.outputs
  const issuesOf = (id: string) => run.nodes.get(id)?.issues ?? []
  const lava = outputsOf('lava')?.map
  const lavaTiles = lava?.kind === 'map' ? Array.from(lava.map.tiles) : null
  // Cold: every channel − 0.35 → temperature [-0.25, 0.15, -0.1, 0.55], water still ≥ 0.5 in cells 0–1 → ice, ice, snow, grass.
  // Mask: temperature − 0.6 > 0 only in cell 3 → lava there.
  check('graph: Map − 0.35 refreezes, then lava stamped where temperature > 0.6', same(lavaTiles, [25, 25, 23, 7]), lavaTiles)
  const coldMap = outputsOf('cold')?.out
  const kept = coldMap?.kind === 'map' && coldMap.map.biome.id.every((v) => v === 3)
  check('graph: whole-map math keeps the biome', kept, coldMap)
  const ramped = outputsOf('ramped')?.map
  const rampedTiles = ramped?.kind === 'map' ? Array.from(ramped.map.tiles) : null
  check('graph: temperature ramps to tiles where water is', same(rampedTiles, [1, 13, 23, 13]), rampedTiles)
  const bad = issuesOf('bad')
  check('graph: Biome into math works on its code', !bad.some((m) => m.startsWith('A:')), bad)
  check('graph: a missing part is said, not dropped', bad.some((m) => m.startsWith("B: the wire's source gave nothing")), bad)
  const lonely = issuesOf('lonely')
  check('graph: unwired required inputs are said', lonely.length === 3, lonely)
  const others = [...run.nodes].filter(([k, r]) => k !== 'bad' && k !== 'lonely' && r.issues.length)
  check('graph: nothing else went wrong', others.length === 0, others)
}

check('grids stay grids', isGrid(row(1, 2, 3, 4)))

// Lerp of two Biomes by a per-cell Color: T is a control, so the result is a Biome per cell, picked not mixed.
{
  const lerp = ([a, b, t]: readonly number[]) => a + (b - a) * t
  const issues: string[] = []
  const t = numberValue('color', [row(0, 0.2, 0.8, 1), row(0, 0.2, 0.8, 1), row(0, 0.2, 0.8, 1), 1])
  const got = mathOver([{ kind: 'biome', id: 0, main: 7 }, { kind: 'biome', id: 3, main: 23 }], lerp, issues, [t])
  const ids = got?.kind === 'biome' && isGrid(got.id) ? Array.from(got.id.values) : []
  check('lerp(Biome, Biome, Color field) → Biome field, A below 0.5, B above', same(ids, [0, 0, 3, 3]) && !issues.length, { ids, issues })
}
out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
