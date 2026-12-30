import './support/viteGlob'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  mapGenBiomeRegistry,
  mapGenMaterialRegistry,
  registerMapGenBiome,
  registerMapGenMaterial,
  type MapGenBiomeDef,
  type MapGenMaterialDef
} from '../src/shared/extensions/mapGen/materials'
import { drawnTerrains, graphResultTiles } from '../src/shared/mapGen/writeMap'
import { bundledAtlas, type TilesetMetaFile } from '../src/engine/maps/bundledAtlas'

const materialsDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'materials')
for (const file of fs.readdirSync(materialsDir).filter((f) => f.endsWith('.json'))) {
  registerMapGenMaterial(JSON.parse(fs.readFileSync(path.join(materialsDir, file), 'utf8')) as MapGenMaterialDef)
}

const biomesDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'biomes')
for (const file of fs.readdirSync(biomesDir).filter((f) => f.endsWith('.json'))) {
  registerMapGenBiome(JSON.parse(fs.readFileSync(path.join(biomesDir, file), 'utf8')) as MapGenBiomeDef)
}

const metaPath = path.join(process.cwd(), 'resources', 'maps', 'terrain-map-v7.tileset.json')
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as TilesetMetaFile

describe('bundled tileset material registrations', () => {
  it('links every non-empty registered mapGen material to a real blend terrain on terrain-map-v7', () => {
    const materials = mapGenMaterialRegistry.list().filter((m) => m.code !== 0)
    assert.ok(materials.length >= 39, `Expected at least 39 non-empty materials, got ${materials.length}`)

    const atlas = bundledAtlas(meta)
    const blendNames = new Set((atlas.blend?.terrains ?? []).map((t) => t.name))
    const terrainOf = drawnTerrains(materials, atlas, undefined)

    const missingInMeta: string[] = []
    const invalidTerrain: string[] = []
    const missingInDrawn: string[] = []

    for (const m of materials) {
      const linked = atlas.materialTerrains?.[m.id]
      if (!linked) missingInMeta.push(m.id)
      else if (!blendNames.has(linked)) invalidTerrain.push(`${m.id} -> ${linked}`)
      if (!terrainOf[m.code]) missingInDrawn.push(m.id)
    }

    assert.deepEqual(missingInMeta, [], `Materials missing from terrain-map-v7.tileset.json: ${missingInMeta.join(', ')}`)
    assert.deepEqual(invalidTerrain, [], `Materials pointing at nonexistent blend terrains: ${invalidTerrain.join(', ')}`)
    assert.deepEqual(missingInDrawn, [], `Materials not resolved by drawnTerrains: ${missingInDrawn.join(', ')}`)
  })

  it('every overworld biome transitions across blendable terrain pairs on terrain-map-v7', () => {
    const atlas = bundledAtlas(meta)
    const names = (atlas.blend?.terrains ?? []).map((t) => t.name)
    const pairCounts = new Map<string, number>()
    for (const corners of Object.values(atlas.blend?.corners ?? {})) {
      const uniq = [...new Set(corners)]
      if (uniq.length === 2) {
        const [a, b] = uniq.sort((x, y) => x - y)
        const key = `${names[a]}<->${names[b]}`
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1)
      }
    }
    const blends = (matA: string, matB: string): boolean => {
      if (matA === matB) return true
      const ta = atlas.materialTerrains?.[matA]
      const tb = atlas.materialTerrains?.[matB]
      if (!ta || !tb) return false
      if (ta === tb) return true
      return (pairCounts.get(`${ta}<->${tb}`) ?? 0) >= 10 || (pairCounts.get(`${tb}<->${ta}`) ?? 0) >= 10
    }

    const evalBiome = (
      biome: MapGenBiomeDef,
      cell: { band: string; height: number; moisture: number; temperature: number; water: number; road: number }
    ): string => {
      for (const rule of biome.rules) {
        const ok = rule.when.every((cond) => {
          if ('band' in cond) return cell.band === cond.band
          const v = cell[cond.field as keyof typeof cell]
          if (typeof v !== 'number') return false
          if (cond.gt !== undefined && !(v > cond.gt)) return false
          if (cond.gte !== undefined && !(v >= cond.gte)) return false
          if (cond.lt !== undefined && !(v < cond.lt)) return false
          if (cond.lte !== undefined && !(v <= cond.lte)) return false
          return true
        })
        if (ok) return rule.material
      }
      return biome.edge
    }

    const overworldIds = ['temperate', 'desert', 'tundra', 'volcanic', 'swamp', 'jungle', 'savanna']
    const failures: string[] = []

    for (const id of overworldIds) {
      const biome = mapGenBiomeRegistry.get(id)
      assert.ok(biome, `Missing biome ${id}`)

      // 1. Coast sweep: sea -> shallows -> beach -> inland ground
      const coastChain = [
        evalBiome(biome, { band: 'sea', height: -10, moisture: 0.4, temperature: 0.3, water: 0, road: 0 }),
        evalBiome(biome, { band: 'sea', height: -2, moisture: 0.4, temperature: 0.3, water: 0, road: 0 }),
        evalBiome(biome, { band: 'shallows', height: 0, moisture: 0.4, temperature: 0.3, water: 0, road: 0 }),
        evalBiome(biome, { band: 'beach', height: 1, moisture: 0.4, temperature: 0.3, water: 0, road: 0 }),
        evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: 0.3, water: 0, road: 0 })
      ]
      for (let i = 1; i < coastChain.length; i++) {
        if (!blends(coastChain[i - 1], coastChain[i])) {
          failures.push(`${id} coast: ${coastChain[i - 1]} <-> ${coastChain[i]}`)
        }
      }

      // 2. Elevation sweep (height 1 -> 24)
      let prev = evalBiome(biome, { band: 'land', height: 1, moisture: 0.4, temperature: 0.25, water: 0, road: 0 })
      for (let h = 2; h <= 24; h++) {
        const cur = evalBiome(biome, { band: 'land', height: h, moisture: 0.4, temperature: 0.25, water: 0, road: 0 })
        if (!blends(prev, cur)) failures.push(`${id} height ${h - 1}->${h}: ${prev} <-> ${cur}`)
        prev = cur
      }

      // 3. Moisture sweep (0.0 -> 1.0) on lowland
      prev = evalBiome(biome, { band: 'land', height: 3, moisture: 0, temperature: 0.25, water: 0, road: 0 })
      for (let step = 1; step <= 20; step++) {
        const cur = evalBiome(biome, { band: 'land', height: 3, moisture: step / 20, temperature: 0.25, water: 0, road: 0 })
        if (!blends(prev, cur)) failures.push(`${id} moisture: ${prev} <-> ${cur}`)
        prev = cur
      }

      // 4. River cross-section (water 100 -> 70 -> 30 -> 0)
      const riverChain = [100, 70, 30, 0].map((w) =>
        evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: 0.25, water: w, road: 0 })
      )
      for (let i = 1; i < riverChain.length; i++) {
        if (!blends(riverChain[i - 1], riverChain[i])) {
          failures.push(`${id} river: ${riverChain[i - 1]} <-> ${riverChain[i]}`)
        }
      }

      // 5. Road over ground
      const ground = evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: 0.25, water: 0, road: 0 })
      const road = evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: 0.25, water: 0, road: 1 })
      if (!blends(ground, road)) failures.push(`${id} road: ${ground} <-> ${road}`)

      // 6. Temperature sweep (-0.5 -> 0.95) on lowland
      prev = evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: -0.5, water: 0, road: 0 })
      for (let step = -9; step <= 19; step++) {
        const cur = evalBiome(biome, { band: 'land', height: 3, moisture: 0.4, temperature: step * 0.05, water: 0, road: 0 })
        if (!blends(prev, cur)) failures.push(`${id} temp ${(step * 0.05).toFixed(2)}: ${prev} <-> ${cur}`)
        prev = cur
      }
    }

    assert.deepEqual(failures, [], `Unblended biome transitions on terrain-map-v7:\n${failures.join('\n')}`)
  })

  it('all overworld, hybrid, and stamp recipes parse cleanly and expose Biome properties', async () => {
    const { parseMapRecipeDsl } = await import('../src/shared/graphTypes')
    const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
    const { pathToFileURL } = await import('node:url')
    const nodeDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'nodes', 'defs')
    for (const file of fs.readdirSync(nodeDir).filter((f) => f.endsWith('.ts'))) {
      await import(pathToFileURL(path.join(nodeDir, file)).href)
    }

    const recipeDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'recipes')
    const required = [
      'overworld-archipelago.maprecipe',
      'overworld-enclosed.maprecipe',
      'overworld-stamped.maprecipe',
      'overworld-void.maprecipe',
      'overworld-roads.maprecipe',
      'overworld-frozen-heart.maprecipe',
      'hybrid-island-caldera.maprecipe',
      'stamp-single-island.maprecipe'
    ]
    for (const file of required) {
      const parsed = parseMapRecipeDsl(fs.readFileSync(path.join(recipeDir, file), 'utf8'), mapNodeRegistry)
      assert.equal(parsed.errors.length, 0, `${file} parse errors: ${JSON.stringify(parsed.errors)}`)
      assert.ok(parsed.recipe, `${file} produced no recipe`)
      const exposedBiomes = (parsed.recipe.graph.properties ?? []).filter((p) => p.type === 'biome' && p.exposed)
      assert.ok(exposedBiomes.length > 0, `${file} should expose at least one biome property`)
    }
  })

  it('MapOutput defaults goBetween to false (preserving pixel-art recipes) while Frozen Heart enables goBetween=true with 0 seams', async () => {
    const { evaluateGraph, MAP_GRAPH_KIND, parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
    const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
    const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')
    const atlas = bundledAtlas(meta)

    // 1. Default on MapOutput (when omitted) stays false so sharp pixel-art recipes never lose bands/water to go-between bridging
    const pixelGraph = {
      id: 'pixel-art-test',
      name: 'Three Tone White',
      width: 16,
      height: 16,
      seed: 'pixel-1',
      nodes: [
        { id: 'n_root', kind: 'root', params: { 'in:size': [16, 16] }, x: 0, y: 0 },
        { id: 'n_fill', kind: 'fill_map', params: { 'in:fill': 'snow' }, x: 200, y: 0 },
        { id: 'n_out', kind: 'map_output', params: { layerName: 'PixelArt' }, x: 400, y: 0 }
      ],
      edges: [
        { id: 'e1', fromNodeId: 'n_root', fromPort: 'out', toNodeId: 'n_fill', toPort: 'in' },
        { id: 'e2', fromNodeId: 'n_fill', fromPort: 'out', toNodeId: 'n_out', toPort: 'map' }
      ]
    }
    const pixelRun = await evaluateGraph(pixelGraph, mapNodeRegistry, MAP_GRAPH_KIND, { width: 16, height: 16, seed: 1 })
    const pixelResult = mapGraphResult(pixelGraph, pixelRun)
    assert.ok(pixelResult, 'Pixel-art graph should produce a MapGraphResult')
    assert.equal(pixelResult.goBetween, false, 'MapOutput should default goBetween to false when omitted')

    // 2. Built-in Frozen Heart explicitly enables goBetween=true and eliminates all snow/ice/stone seams
    const recipePath = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'recipes', 'overworld-frozen-heart.maprecipe')
    const parsed = parseMapRecipeDsl(fs.readFileSync(recipePath, 'utf8'), mapNodeRegistry)
    assert.equal(parsed.errors.length, 0)
    assert.ok(parsed.recipe)

    const graph = { ...parsed.recipe.graph, width: 64, height: 64 }
    const run = await evaluateGraph(graph, mapNodeRegistry, MAP_GRAPH_KIND, {
      width: 64,
      height: 64,
      seed: seedNumber(graph.seed)
    })
    const result = mapGraphResult(graph, run)
    assert.ok(result, 'Frozen Heart should produce a MapGraphResult')
    assert.equal(result.goBetween, true, 'Frozen Heart should explicitly enable goBetween')

    const drawn = graphResultTiles(result, atlas)
    const pairs = new Set(drawn.unblended.map((u) => [u.a, u.b].sort().join('<->')))
    for (const forbidden of [
      'Dirt_Brown<->Water_Shallows_Sand',
      'Ice<->Water_Shallows_Sand',
      'Ice<->Sand',
      'Sand<->Snow_1',
      'Grass<->Snow_1',
      'Snow_1<->Stone_Tan',
      'Dirt_Brown<->Stone_Tan'
    ]) {
      assert.equal(pairs.has(forbidden), false, `Forbidden unblended seam still present: ${forbidden}`)
    }
  })

  it('ImageNode respects maxSide in Draft mode, preserves full ownGrid dimensions at a Size of its own, and evaluateGraph aborts cleanly', async () => {
    const { evaluateGraph, MAP_GRAPH_KIND } = await import('../src/shared/graphTypes')
    const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
    const { setMapGenHost, mapGenHost } = await import('../src/shared/mapGen/host')
    const { draftDimensions } = await import('../src/shared/mapGen/boundedCache')

    const prevHost = mapGenHost()
    let seenMaxSide: number | undefined
    setMapGenHost({
      version: () => 1,
      findMap: async () => ({ data: null, key: 'none' }),
      readMade: async () => null,
      readPixels: async (_asset, size, _repeat, maxSide) => {
        seenMaxSide = maxSide
        const fullWidth = size?.width ?? 1752
        const fullHeight = size?.height ?? 2400
        const scaled = maxSide && Math.max(fullWidth, fullHeight) > maxSide ? draftDimensions(fullWidth, fullHeight, maxSide) : null
        const width = scaled ? scaled.width : fullWidth
        const height = scaled ? scaled.height : fullHeight
        const data = new Uint8ClampedArray(width * height * 4)
        data.fill(255)
        return { width, height, ...(scaled ? { fullWidth, fullHeight } : {}), data }
      }
    })

    try {
      const doc = {
        id: 'img-draft-test',
        name: 'Huge Image Test',
        width: 200,
        height: 200,
        seed: 'img-1',
        nodes: [
          { id: 'n_img', kind: 'image_field', params: { 'inline:image': 'asset-huge', 'inline:size': [1752, 2400] }, x: 0, y: 0 },
          { id: 'n_sel', kind: 'select_range', params: { 'in:range': [0.2, 0.8] }, x: 200, y: 0 }
        ],
        edges: [{ id: 'e1', fromNodeId: 'n_img', fromPort: 'brightness', toNodeId: 'n_sel', toPort: 'in' }]
      }

      // 1. Draft mode scales 1752x2400 down to <=256 while preserving full={1752,2400} (never 1x1!)
      const run = await evaluateGraph(doc, mapNodeRegistry, MAP_GRAPH_KIND, { width: 200, height: 200, seed: 1, maxSide: 256 })
      assert.equal(seenMaxSide, 256, 'ImageNode should forward io.env.maxSide to host.readPixels')
      const imgRun = run.nodes.get('n_img')
      assert.ok(imgRun?.own, 'ImageNode run should carry own grid metadata')
      assert.ok(Math.max(imgRun.own.width, imgRun.own.height) <= 256, `Draft ImageNode should cap longest side to 256, got ${imgRun.own.width}x${imgRun.own.height}`)
      assert.deepEqual(imgRun.own.full, { width: 1752, height: 2400 }, 'a sized Image in Draft mode should preserve its full dimensions, never 1x1')

      // 2. Cooperative cancellation via AbortSignal stops before running subsequent nodes
      const ac = new AbortController()
      let visited = 0
      const aborted = await evaluateGraph(
        doc,
        mapNodeRegistry,
        MAP_GRAPH_KIND,
        { width: 200, height: 200, seed: 1, maxSide: 256 },
        undefined,
        undefined,
        undefined,
        () => {
          visited++
          if (visited === 1) ac.abort()
        },
        { signal: ac.signal, yieldStep: async () => undefined }
      )
      assert.equal(aborted.nodes.size, 0, 'Aborted evaluation should stop cleanly before running further nodes')
    } finally {
      if (prevHost) setMapGenHost(prevHost)
    }
  })

  it('graphEvalKey ignores node positions, labels, ui:* panel/fold flags, $exposed, and undefined params', async () => {
    const { graphEvalKey, COLLAPSED_KEY, SETTINGS_OPEN_KEY, SETTINGS_TAB_KEY, EXPANDED_INPUTS_KEY, EXPANDED_OUTPUTS_KEY, EXPOSED_PORTS_KEY } = await import('../src/shared/graphTypes')

    const base = {
      nodes: [
        { id: 'n1', kind: 'root', x: 10, y: 20, label: 'Start', params: { 'inline:size': [200, 200] } },
        { id: 'n2', kind: 'map_output', x: 300, y: 20, params: { layerName: 'Out' } }
      ],
      edges: [{ id: 'e1', fromNodeId: 'n1', fromPort: 'out', toNodeId: 'n2', toPort: 'map' }],
      properties: [{ id: 'p1', name: 'Drop', type: 'float', value: 0.7, exposed: true, hint: 'old hint' }]
    }
    const movedAndToggled = {
      nodes: [
        {
          id: 'n1',
          kind: 'root',
          x: 940,
          y: -480,
          label: 'Renamed UI label',
          params: {
            'inline:size': [200, 200],
            [COLLAPSED_KEY]: true,
            [SETTINGS_OPEN_KEY]: true,
            [SETTINGS_TAB_KEY]: 'Settings',
            [EXPANDED_INPUTS_KEY]: ['size'],
            [EXPANDED_OUTPUTS_KEY]: ['out'],
            [EXPOSED_PORTS_KEY]: ['out'],
            optionalUnused: undefined
          }
        },
        { id: 'n2', kind: 'map_output', x: 1420, y: 610, params: { layerName: 'Out', [COLLAPSED_KEY]: false } }
      ],
      edges: [{ id: 'e1', fromNodeId: 'n1', fromPort: 'out', toNodeId: 'n2', toPort: 'map' }],
      properties: [{ id: 'p1', name: 'Different UI name', type: 'float', value: 0.7, exposed: false, hint: 'new hint' }]
    }
    assert.equal(
      graphEvalKey(base, { width: 200, height: 200, seed: 'abc' }),
      graphEvalKey(movedAndToggled, { width: 200, height: 200, seed: 'abc' }),
      'Moving nodes or toggling UI panels/folds must never change graphEvalKey'
    )
  })

  it('engine MapGenHost decodes PNG pixels (and window-supplied PNG bytes) so ImageNode applies in maps.applyGraph', async () => {
    const { decodeAndResizePng, withSuppliedPictures } = await import('../src/engine/mapGraphs/host')
    const { evaluateGraph, MAP_GRAPH_KIND } = await import('../src/shared/graphTypes')
    const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
    const { mapGraphResult } = await import('../src/shared/mapGen/nodes/result')

    // Read a real shipped PNG from resources/ so we test genuine PNG decoding + resizing + repeat + maxSide
    const pngPath = path.join(process.cwd(), 'resources', 'maps', 'terrain-map-v7.png')
    const pngBytes = fs.readFileSync(pngPath)

    const resized = decodeAndResizePng(pngBytes, { width: 16, height: 12 }, 1)
    assert.equal(resized.width, 16)
    assert.equal(resized.height, 12)
    assert.equal(resized.data.length, 16 * 12 * 4)

    const capped = decodeAndResizePng(pngBytes, { width: 200, height: 100 }, 2, 32)
    assert.equal(capped.width, 32)
    assert.equal(capped.height, 16)
    assert.equal(capped.fullWidth, 200)
    assert.equal(capped.fullHeight, 100)

    // Evaluate a graph containing an ImageNode through the engine's registered MapGenHost using supplied PNG bytes
    const doc = {
      id: 'engine-image-apply-test',
      name: 'Island from Image',
      width: 16,
      height: 16,
      seed: 'img-engine-1',
      nodes: [
        { id: 'n_root', kind: 'root', params: { 'inline:size': [16, 16] }, x: 0, y: 0 },
        { id: 'n_img', kind: 'image_field', params: { 'inline:image': 'test-supplied-img', 'inline:size': [16, 16] }, x: 200, y: 0 },
        { id: 'n_fill', kind: 'fill_map', params: { 'inline:fill': 'snow' }, x: 400, y: 0 },
        { id: 'n_out', kind: 'map_output', params: { layerName: 'Island' }, x: 600, y: 0 }
      ],
      edges: [
        { id: 'e1', fromNodeId: 'n_root', fromPort: 'out', toNodeId: 'n_fill', toPort: 'in' },
        { id: 'e2', fromNodeId: 'n_img', fromPort: 'brightness', toNodeId: 'n_fill', toPort: 'mask' },
        { id: 'e3', fromNodeId: 'n_fill', fromPort: 'out', toNodeId: 'n_out', toPort: 'map' }
      ]
    }
    const run = await withSuppliedPictures({ 'test-supplied-img': pngBytes.toString('base64') }, () =>
      evaluateGraph(doc, mapNodeRegistry, MAP_GRAPH_KIND, { width: 16, height: 16, seed: 1 })
    )
    const issues = [...run.nodes.values()].flatMap((n) => n.issues)
    assert.deepEqual(issues, [], `ImageNode graph should evaluate cleanly in engine host, got issues: ${issues.join('; ')}`)
    const result = mapGraphResult(doc, run)
    assert.ok(result, 'ImageNode graph should produce a MapGraphResult in engine host')
    assert.equal(result.map.width, 16)
    assert.equal(result.map.height, 16)
  })
})
