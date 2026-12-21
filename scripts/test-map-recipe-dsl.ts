/**
 * Round-trip and defensive parsing tests for `.maprecipe` DSL:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-map-recipe-dsl.ts`.
 * Exits 1 on any mismatch.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const req = createRequire(path.resolve('package.json'))
req(path.resolve('src/shared/mapGen/registerGenerators.ts'))
const { mapNodeRegistry } = req(path.resolve('src/shared/extensions/mapGen/nodes.ts')) as typeof import('@shared/extensions/mapGen/nodes')
const { formatMapRecipeDsl, parseMapRecipeDsl } = req(path.resolve('src/shared/graphTypes/index.ts')) as typeof import('@shared/graphTypes')
const { validateMapGraphReferences } = req(path.resolve('src/shared/mapGen/validateRefs.ts')) as typeof import('@shared/mapGen/validateRefs')

for (const sub of ['materials', 'biomes', 'nodes/defs']) {
  const dir = path.resolve('src/shared/mapGen', sub)
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) req(path.join(dir, f))
}

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

// 1. Round-trip every built-in `.maprecipe` file in src/shared/mapGen/recipes/
const recipesDir = path.resolve('src/shared/mapGen/recipes')
const files = fs.readdirSync(recipesDir).filter((f) => f.endsWith('.maprecipe')).sort()
check(`found built-in .maprecipe files (${files.length})`, files.length >= 25, files.length)

for (const file of files) {
  const raw = fs.readFileSync(path.join(recipesDir, file), 'utf8')
  const p1 = parseMapRecipeDsl(raw, mapNodeRegistry)
  check(`${file}: parses with 0 errors`, Boolean(p1.recipe) && p1.errors.length === 0, p1.errors)
  if (!p1.recipe) continue
  const formatted = formatMapRecipeDsl(p1.recipe.graph, mapNodeRegistry, { includePositions: true, meta: p1.recipe.meta })
  const p2 = parseMapRecipeDsl(formatted, mapNodeRegistry)
  check(
    `${file}: lossless round-trip`,
    Boolean(p2.recipe) && same(p1.recipe.graph, p2.recipe?.graph) && same(p1.recipe.meta, p2.recipe?.meta),
    { err: p2.errors }
  )
}

// 2. Complex graph round-trip (labels, expose, variadic inputs, seed, mode, ramp, curve, weights, part wires, multiline)
{
  const complex = `
# Complex recipe with multiline params and every modifier
[meta]
id = custom:complex-test
name = Complex Test
category = Proof
size = 96
seed = complex-42
description = Tests curves, weights, ramps, variadic inputs, exposed ports, and unfolded wires.

[nodes]
root = root(size=[96, 96]) at=60,180
rooms = randomize_biome(
  chance=0.75,
  a=ice_cave,
  b=lava_cave,
  c=volcanic
) label="Room Biomes" inputs=[c] expose=[chance] seed=7 at=360,180
carve = carve_path(
  fill=fresh_water,
  depth=[{ t: 0, value: 1 }, { t: 0.5, value: 0.6 }, { t: 1, value: 0.1 }],
  mode.fill=code,
  ramp.fill={ stops: [{ at: 0, code: 1 }, { at: 1, code: 7 }] }
) at=660,180
corr = corridor_pass(corridorStyles={ straight: 3, winding: 5 }) at=960,180
out = map_output(layerName="Complex Map", terrains={ grass: "grass", lava: "lava" }) at=1260,180

[wires]
root.out -> carve.in
carve.map.rooms -> rooms.shapes
rooms.out -> out.map.biome
carve.map -> corr.dungeon
corr.dungeon -> out.map
`
  const p1 = parseMapRecipeDsl(complex, mapNodeRegistry)
  check('complex: parses cleanly', Boolean(p1.recipe) && p1.errors.length === 0, p1.errors)
  if (p1.recipe) {
    const formatted = formatMapRecipeDsl(p1.recipe.graph, mapNodeRegistry, { includePositions: true, meta: p1.recipe.meta })
    const p2 = parseMapRecipeDsl(formatted, mapNodeRegistry)
    check('complex: lossless round-trip', Boolean(p2.recipe) && same(p1.recipe.graph, p2.recipe?.graph), p2.errors)
    const rooms = p1.recipe.graph.nodes.find((n) => n.id === 'rooms')
    check('complex: label, $exposed, $inputs, $seed preserved', rooms?.label === 'Room Biomes' && same(rooms.params.$exposed, ['chance']) && same(rooms.params.$inputs, ['c']) && rooms.params.$seed === 7, rooms)
    const carve = p1.recipe.graph.nodes.find((n) => n.id === 'carve')
    check('complex: mode:fill and ramp:fill preserved', carve?.params['mode:fill'] === 'code' && Boolean(carve?.params['ramp:fill']), carve?.params)
  }
}

// 3. Order-independence, Unicode arrows, auto-layout, and Markdown code fence stripping
{
  const fenced = [
    '```maprecipe',
    '[wires]',
    'a.out → b.in',
    '[nodes]',
    'b = map_output(layerName=Out)',
    'a = root(size=[32, 32])',
    '```'
  ].join('\n')
  const res = parseMapRecipeDsl(fenced, mapNodeRegistry)
  check('fenced + shuffled sections + Unicode arrow parses', Boolean(res.recipe) && res.errors.length === 0, res.errors)
  if (res.recipe) {
    const a = res.recipe.graph.nodes.find((n) => n.id === 'a')!
    const b = res.recipe.graph.nodes.find((n) => n.id === 'b')!
    check('auto-layout places downstream node to the right of upstream node', b.x > a.x, { a: [a.x, a.y], b: [b.x, b.y] })
  }
}

// 4. Defensive parsing & missing references (unknown node, unknown biome/tile, missing image, missing subgraph, bad line, prototype pollution)
{
  const broken = `
[nodes]
root = root(size=[64, 64])
mystery = some_missing_module_node(foo=123, inline.bar=456)
land = shaper_stamped(biome=nonexistent_biome)
tile = value_tile(value=nonexistent_tile)
img = image_field(size=[64, 64], image="missing-uuid-999")
sub = subgraph(graph="missing:subgraph")
root = root(size=[16, 16])
this line is malformed without equals
badkey = value_float(__proto__=1)

[wires]
root.out -> land.in
ghost.out -> land.size
`
  const res = parseMapRecipeDsl(broken, mapNodeRegistry)
  check('defensive: still produces a loadable graph despite bad lines', Boolean(res.recipe), res.errors)
  check('defensive: reports malformed line & forbidden key errors', res.errors.length >= 2, res.errors)
  check('defensive: reports duplicate node & dangling wire warnings', res.warnings.length >= 2, res.warnings)
  if (res.recipe) {
    const refIssues = validateMapGraphReferences(res.recipe.graph, () => false)
    const kinds = new Set(refIssues.map((i) => i.kind))
    check('defensive: flags unknown node, biome, tile, image, and subgraph', kinds.has('node') && kinds.has('biome') && kinds.has('tile') && kinds.has('image') && kinds.has('subgraph'), refIssues)
    // Unknown node round-trips without losing its params
    const formatted = formatMapRecipeDsl(res.recipe.graph, mapNodeRegistry, { includePositions: true })
    const reparsed = parseMapRecipeDsl(formatted, mapNodeRegistry)
    const m1 = res.recipe.graph.nodes.find((n) => n.id === 'mystery')
    const m2 = reparsed.recipe?.graph.nodes.find((n) => n.id === 'mystery')
    check('defensive: unknown node params survive round-trip', same(m1?.params, m2?.params), { m1: m1?.params, m2: m2?.params })
  }
}

out(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
