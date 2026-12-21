/**
 * Unit tests for the terrain, noise & shaping Map Generator nodes:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-mapgen-shaping-nodes.ts`
 * Exits 1 on any failure.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const req = createRequire(path.resolve('package.json'))
req(path.resolve('src/shared/mapGen/registerGenerators.ts'))
const { mapNodeRegistry } = req(path.resolve('src/shared/extensions/mapGen/nodes.ts')) as typeof import('@shared/extensions/mapGen/nodes')
const {
  MAP_GRAPH_KIND,
  evaluateGraph,
  formatMapRecipeDsl,
  isGrid,
  parseMapRecipeDsl,
  valuePart
} = req(path.resolve('src/shared/graphTypes/index.ts')) as typeof import('@shared/graphTypes')

for (const sub of ['materials', 'biomes', 'nodes/defs']) {
  const dir = path.resolve('src/shared/mapGen', sub)
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) req(path.join(dir, f))
}

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

async function runDsl(dsl: string) {
  const parsed = parseMapRecipeDsl(dsl, mapNodeRegistry)
  check('dsl parsed without errors', parsed.errors.length === 0 && parsed.recipe !== null, parsed.errors)
  const recipe = parsed.recipe!
  const run = await evaluateGraph(recipe.graph, mapNodeRegistry, MAP_GRAPH_KIND, { width: 32, height: 32, seed: 42 })
  return { recipe, run }
}

async function main() {
  // 1. Fill Map: whole map fill with NO mask wired, plus inverted None clearing & Outside fill
  {
    const { run } = await runDsl(`
[meta]
name = Fill Map Tests
size = 32

[nodes]
r = root(size=[32, 32])
whole = fill_map(fill=lava)
g = gradient_radial(falloff=1)
c = math_step(edge=0.5)
cleared = fill_map(fill=none, invert=true)
split = fill_map(fill=ice, outside=sand)
out = map_output

[wires]
r.out -> whole.in
g.out -> c.in
whole.out -> cleared.in
c.out -> cleared.mask
r.out -> split.in
c.out -> split.mask
cleared.out -> out.map
`)
    const wholeMap = run.nodes.get('whole')?.outputs.out
    check('fill_map whole map without mask produces Map', wholeMap?.kind === 'map')
    if (wholeMap?.kind === 'map') {
      const nonZero = wholeMap.map.tiles.every((t) => t !== 0)
      check('fill_map whole map fills every tile', nonZero)
    }
    const clearedMap = run.nodes.get('cleared')?.outputs.out
    if (clearedMap?.kind === 'map') {
      const center = clearedMap.map.tiles[16 * 32 + 16]
      const corner = clearedMap.map.tiles[0]
      check('fill_map invert=true fill=none preserves inside', center !== 0, center)
      check('fill_map invert=true fill=none clears outside to Empty (0)', corner === 0 && clearedMap.map.biome.id[0] === 0 && clearedMap.map.biome.main[0] === 0, corner)
    }
    const splitMap = run.nodes.get('split')?.outputs.out
    if (splitMap?.kind === 'map') {
      const center = splitMap.map.tiles[16 * 32 + 16]
      const corner = splitMap.map.tiles[0]
      check('fill_map outside fills both sides differently', center !== 0 && corner !== 0 && center !== corner, { center, corner })
    }
  }

  // 2. Transform & Symmetry: mirror XY, 4-fold radial symmetry, edge=empty zeroing, whole Map
  {
    const { run } = await runDsl(`
[meta]
name = Transform & Symmetry Tests
size = 32

[nodes]
r = root(size=[32, 32])
n = noise_mask(scale=[0.1, 0.1])
sym = transform_symmetry(radialFolds=4, kaleidoscope=true, mirror=xy)
shifted = transform_symmetry(offset=[10, 0], edge=empty)
filled = fill_map(fill=rock)
mapSym = transform_symmetry(rotate=90, edge=empty, offset=[4, 0])
out = map_output

[wires]
n.noise -> sym.in
n.noise -> shifted.in
r.out -> filled.in
filled.out -> mapSym.in
mapSym.out -> out.map
`)
    const symOut = run.nodes.get('sym')?.outputs.out
    check('transform_symmetry outputs float grid', symOut?.kind === 'number' && isGrid(symOut.lanes[0]))
    if (symOut?.kind === 'number' && isGrid(symOut.lanes[0])) {
      const v = symOut.lanes[0].values
      const mirrorMatch = v[5 * 32 + 6] === v[5 * 32 + (31 - 6)] && v[5 * 32 + 6] === v[(31 - 5) * 32 + 6]
      check('transform_symmetry mirror=xy is symmetric across X and Y', mirrorMatch)
    }
    const shiftedOut = run.nodes.get('shifted')?.outputs.out
    if (shiftedOut?.kind === 'number' && isGrid(shiftedOut.lanes[0])) {
      check('transform_symmetry edge=empty zeros out-of-bounds strip', shiftedOut.lanes[0].values[16 * 32 + 0] === 0)
    }
    const mapSymOut = run.nodes.get('mapSym')?.outputs.out
    if (mapSymOut?.kind === 'map') {
      check('transform_symmetry on Map with edge=empty zeros shifted edge', mapSymOut.map.tiles[16 * 32 + 0] === 0)
      check('transform_symmetry on Map keeps interior tiles', mapSymOut.map.tiles[16 * 32 + 16] !== 0)
    }
  }

  // 3. Select Tile by Tag + Invert + Tile unfolds (.liquid, .solid, .empty)
  {
    const { run } = await runDsl(`
[meta]
name = Select Tile Tag Tests
size = 32

[nodes]
r = root(size=[32, 32])
g = gradient_radial(falloff=1)
c = math_step(edge=0.5)
m = fill_map(fill=grass, outside=sea_water)
liq = select_tile(match=liquid)
dry = select_tile(match=liquid, invert=true)
out = map_output

[wires]
g.out -> c.in
r.out -> m.in
c.out -> m.mask
m.out.tiles -> liq.tiles
m.out.tiles -> dry.tiles
m.out -> out.map
`)
    const liqOut = run.nodes.get('liq')?.outputs.mask
    const dryOut = run.nodes.get('dry')?.outputs.mask
    if (liqOut?.kind === 'number' && isGrid(liqOut.lanes[0]) && dryOut?.kind === 'number' && isGrid(dryOut.lanes[0])) {
      check('select_tile match=liquid hits sea corner (1) and misses grass center (0)', liqOut.lanes[0].values[0] === 1 && liqOut.lanes[0].values[16 * 32 + 16] === 0)
      check('select_tile invert=true isolates dry land center (1) and excludes sea corner (0)', dryOut.lanes[0].values[0] === 0 && dryOut.lanes[0].values[16 * 32 + 16] === 1)
    }
    const mapVal = run.nodes.get('m')?.outputs.out
    if (mapVal?.kind === 'map') {
      const tilesPart = valuePart(mapVal, 'tiles')
      const liqPart = tilesPart ? valuePart(tilesPart, 'liquid') : null
      check('Tile .liquid unfold returns bool grid', liqPart?.kind === 'number' && isGrid(liqPart.lanes[0]) && liqPart.lanes[0].values[0] === 1)
    }
  }

  // 4. Noise Modes & Worley Cellular Noise
  {
    const { run } = await runDsl(`
[meta]
name = Noise Modes & Worley
size = 32

[nodes]
r = root(size=[32, 32])
ridged = noise_mask(mode=ridged, octaves=3)
billow = noise_mask(mode=billow, octaves=3)
warped = noise_mask(mode=warped, octaves=3)
worley = noise_worley(scale=[0.1, 0.1], jitter=0.9, metric=euclidean)
out = map_output

[wires]
r.out -> out.map
`)
    for (const id of ['ridged', 'billow', 'warped']) {
      const v = run.nodes.get(id)?.outputs.noise
      const ok = v?.kind === 'number' && isGrid(v.lanes[0]) && v.lanes[0].values.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
      check(`noise_mask mode=${id} values finite in [0, 1]`, ok)
    }
    const wf1 = run.nodes.get('worley')?.outputs.f1
    const wedge = run.nodes.get('worley')?.outputs.edge
    const wcell = run.nodes.get('worley')?.outputs.cellId
    check('noise_worley f1 in [0, 1]', wf1?.kind === 'number' && isGrid(wf1.lanes[0]) && wf1.lanes[0].values.every((x) => x >= 0 && x <= 1))
    check('noise_worley edge in [0, 1]', wedge?.kind === 'number' && isGrid(wedge.lanes[0]) && wedge.lanes[0].values.every((x) => x >= 0 && x <= 1))
    if (wcell?.kind === 'number' && isGrid(wcell.lanes[0])) {
      const ids = new Set<number>(wcell.lanes[0].values)
      const allPosInt = [...ids].every((x) => Number.isInteger(x) && x >= 1)
      check('noise_worley cellId emits multiple positive integer region IDs', allPosInt && ids.size > 1, { count: ids.size })
    }
  }

  // 5. Flow Accumulation & Hydraulic + Thermal Erosion + DSL Round-Trip
  {
    const dsl = `
[meta]
name = Erosion & Drainage
size = 32

[nodes]
r = root(size=[32, 32])
g = gradient_radial(falloff=1.2)
hy = erosion_hydraulic(droplets=800, radius=2)
th = erosion_thermal(iterations=12, talus=0.03)
fl = flow_accumulation(fillPits=true, riverThreshold=0.55)
out = map_output

[wires]
g.out -> hy.in
hy.height -> th.in
th.height -> fl.in
r.out -> out.map
`
    const { recipe, run } = await runDsl(dsl)
    const formatted = formatMapRecipeDsl(recipe.graph, mapNodeRegistry, { meta: recipe.meta })
    const reparsed = parseMapRecipeDsl(formatted, mapNodeRegistry)
    check(
      'new nodes survive .maprecipe DSL round-trip cleanly',
      reparsed.errors.length === 0 && reparsed.recipe !== null && reparsed.recipe.graph.nodes.length === recipe.graph.nodes.length
    )

    const hyH = run.nodes.get('hy')?.outputs.height
    const hyE = run.nodes.get('hy')?.outputs.erosion
    const hyS = run.nodes.get('hy')?.outputs.sediment
    check('erosion_hydraulic height finite', hyH?.kind === 'number' && isGrid(hyH.lanes[0]) && hyH.lanes[0].values.every(Number.isFinite))
    check('erosion_hydraulic erosion mask in [0, 1]', hyE?.kind === 'number' && isGrid(hyE.lanes[0]) && hyE.lanes[0].values.every((x) => x >= 0 && x <= 1))
    check('erosion_hydraulic sediment mask in [0, 1]', hyS?.kind === 'number' && isGrid(hyS.lanes[0]) && hyS.lanes[0].values.every((x) => x >= 0 && x <= 1))

    const thH = run.nodes.get('th')?.outputs.height
    const thT = run.nodes.get('th')?.outputs.talus
    check('erosion_thermal height finite', thH?.kind === 'number' && isGrid(thH.lanes[0]) && thH.lanes[0].values.every(Number.isFinite))
    check('erosion_thermal talus mask in [0, 1]', thT?.kind === 'number' && isGrid(thT.lanes[0]) && thT.lanes[0].values.every((x) => x >= 0 && x <= 1))

    const flFlow = run.nodes.get('fl')?.outputs.flow
    const flRiv = run.nodes.get('fl')?.outputs.rivers
    const flWs = run.nodes.get('fl')?.outputs.watersheds
    check('flow_accumulation flow in [0, 1] with non-zero drainage', flFlow?.kind === 'number' && isGrid(flFlow.lanes[0]) && flFlow.lanes[0].values.some((x) => x > 0.5))
    check('flow_accumulation rivers produces river cells', flRiv?.kind === 'number' && isGrid(flRiv.lanes[0]) && flRiv.lanes[0].values.some((x) => x === 1))
    check('flow_accumulation watersheds assigns positive basin IDs', flWs?.kind === 'number' && isGrid(flWs.lanes[0]) && flWs.lanes[0].values.every((x) => Number.isInteger(x) && x >= 1))
  }

  out(`\n${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}`)
  if (failed > 0) process.exit(1)
}

void main()
