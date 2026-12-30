import './support/viteGlob'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  registerMapGenBiome,
  registerMapGenMaterial,
  type MapGenBiomeDef,
  type MapGenMaterialDef
} from '../src/shared/extensions/mapGen/materials'
import { bundledAtlas, type TilesetMetaFile } from '../src/engine/maps/bundledAtlas'

const materialsDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'materials')
for (const file of fs.readdirSync(materialsDir).filter((f) => f.endsWith('.json'))) {
  registerMapGenMaterial(JSON.parse(fs.readFileSync(path.join(materialsDir, file), 'utf8')) as MapGenMaterialDef)
}
const biomesDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'biomes')
for (const file of fs.readdirSync(biomesDir).filter((f) => f.endsWith('.json'))) {
  registerMapGenBiome(JSON.parse(fs.readFileSync(path.join(biomesDir, file), 'utf8')) as MapGenBiomeDef)
}
const nodeDir = path.join(process.cwd(), 'src', 'shared', 'mapGen', 'nodes', 'defs')
for (const file of fs.readdirSync(nodeDir).filter((f) => f.endsWith('.ts'))) {
  await import(pathToFileURL(path.join(nodeDir, file)).href)
}

const { parseMapRecipeDsl, seedNumber } = await import('../src/shared/graphTypes')
const { mapNodeRegistry } = await import('../src/shared/extensions/mapGen/nodes')
const { graphSource } = await import('../src/shared/mapGen/generatedSource')
const { graphAtSize } = await import('../src/shared/mapGen/nodes/graph')
const { BoundedGraphCache } = await import('../src/shared/mapGen/boundedCache')
const { HeldBakeHost, bakeInBatches, generatorBake, placeInBatches } = await import('../src/shared/mapBake')
const { completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { tileLayersIn } = await import('../src/shared/mapLayers/tileLayers')
const { tileAt } = await import('../src/shared/mapLayers/tileGrid')
const { readMadeWindow, storedMadeSize } = await import('../src/shared/mapGen/storedMap')
const { readOrSynthesizeMapWindow } = await import('../src/shared/mapGen/mapFromTiles')
const metaPath = path.join(process.cwd(), 'resources', 'maps', 'terrain-map-v7.tileset.json')
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as TilesetMetaFile
const atlas = bundledAtlas(meta)

const tileset = {
  id: 'ts1',
  name: 'Terrain',
  image: 'asset1',
  first: 1,
  tile: { w: 32, h: 32 },
  columns: meta.columns ?? 16,
  count: meta.tileCount ?? 1024,
  margin: 0,
  spacing: 0
}
const terrain = { atlas: () => atlas, terrainType: () => null } as never

const readRecipe = (rel: string) => {
  const text = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8')
  const parsed = parseMapRecipeDsl(text, mapNodeRegistry)
  assert.equal(parsed.errors.length, 0, parsed.errors.join('; '))
  assert.ok(parsed.recipe)
  return parsed.recipe.graph
}

describe('map mutator across multi-chunk and stamped/expanded maps', () => {
  it('mutates all 4 chunks of a 256x256 generated map (not just chunk 0,0)', async () => {
    const genGraph = graphAtSize(readRecipe('src/shared/mapGen/recipes/overworld-enclosed.maprecipe'), { width: 256, height: 256 })
    const { source: genSource } = await graphSource(genGraph, {
      env: { seed: seedNumber(genGraph.seed) },
      cache: new BoundedGraphCache(),
      gathered: new Map()
    })
    assert.ok(genSource)

    const baseLayer = completeMapLayer('Ground', 256, 256)
    const baseMap = { id: 'm1', name: 'Test', tile: { w: 32, h: 32 }, tilesets: [tileset], layers: [baseLayer], updatedAt: 0 }
    const host = new HeldBakeHost(baseMap)

    await bakeInBatches(
      generatorBake({ map: host.outline, generated: genSource, into: baseLayer.id, label: 'Gen', tileset, terrain }),
      ['generated'],
      host,
      4,
      null
    )

    const baked = host.map()
    const bakedLayer = baked.layers[0]
    assert.equal(bakedLayer.kind, 'map')
    assert.deepEqual(storedMadeSize(bakedLayer.made), { width: 256, height: 256 })

    const beforeHost = new HeldBakeHost(baked)
    const beforeGround = tileLayersIn(bakedLayer.layers)[0]
    const beforeChunks = Object.fromEntries(Object.entries(beforeGround.chunks).map(([k, v]) => [k, v.slice()]))
    assert.deepEqual(Object.keys(beforeChunks).sort(), ['0,0', '0,1', '1,0', '1,1'])

    const mutGraph = { ...readRecipe('src/shared/mapGen/recipes/mutate-water-to-lava.maprecipe'), width: 256, height: 256 }
    const { source: mutSource } = await graphSource(mutGraph, {
      env: {
        seed: seedNumber(mutGraph.seed),
        givenReader: {
          key: 'm1:ground',
          read: async (area) => ({
            kind: 'map',
            map: readOrSynthesizeMapWindow(
              area,
              readMadeWindow(bakedLayer.made, area.column, area.row, area.columns, area.rows),
              (c, r) => tileAt(beforeGround, c, r),
              baked.tilesets,
              () => atlas
            )
          })
        }
      },
      cache: new BoundedGraphCache(),
      gathered: new Map()
    })
    assert.ok(mutSource)

    await placeInBatches(
      beforeHost.outline,
      { source: mutSource, column: 0, row: 0, into: baseLayer.id, tileset, terrain, changing: true },
      beforeHost,
      4,
      null
    )

    const mutated = beforeHost.map()
    const mutLayer = mutated.layers[0]
    assert.equal(mutLayer.kind, 'map')
    const afterGround = tileLayersIn(mutLayer.layers)[0]

    const changedChunks = ['0,0', '1,0', '0,1', '1,1'].filter((key) => {
      const a = beforeChunks[key]
      const b = afterGround.chunks[key]
      return a && b && a.some((v, i) => v !== b[i])
    })
    assert.deepEqual(changedChunks.sort(), ['0,0', '0,1', '1,0', '1,1'])
  })

  it('mutates stamped & negative chunks outside original 128x128 made land (not just chunk 0,0)', async () => {
    // 1. Start with a 128x128 generated map (ONLY chunk 0,0 has stored `made` data!)
    const gen128 = graphAtSize(readRecipe('src/shared/mapGen/recipes/overworld-enclosed.maprecipe'), { width: 128, height: 128 })
    const { source: src128 } = await graphSource(gen128, {
      env: { seed: seedNumber(gen128.seed) },
      cache: new BoundedGraphCache(),
      gathered: new Map()
    })
    assert.ok(src128)

    const baseLayer = completeMapLayer('Ground', 128, 128)
    const baseMap = { id: 'm2', name: 'Expanded', tile: { w: 32, h: 32 }, tilesets: [tileset], layers: [baseLayer], updatedAt: 0 }
    const host = new HeldBakeHost(baseMap)
    await bakeInBatches(
      generatorBake({ map: host.outline, generated: src128, into: baseLayer.id, label: 'Gen', tileset, terrain }),
      ['generated'],
      host,
      4,
      null
    )

    // 2. Stamp additional 128x128 islands into chunk (1,0), chunk (0,1), and negative chunk (-1,0)
    for (const [col, row] of [[128, 0], [0, 128], [-128, 0]]) {
      await placeInBatches(
        host.outline,
        { source: src128, column: col, row, into: baseLayer.id, tileset, terrain },
        host,
        4,
        null
      )
    }

    const expanded = host.map()
    const expLayer = expanded.layers[0]
    assert.equal(expLayer.kind, 'map')
    // Stored `made` is still ONLY 128x128 (chunk 0,0), while `area` spans (-128..256, 0..256)
    assert.deepEqual(storedMadeSize(expLayer.made), { width: 128, height: 128 })
    assert.deepEqual(expLayer.area, { column: -128, row: 0, columns: 384, rows: 256 })

    const beforeGround = tileLayersIn(expLayer.layers)[0]
    const beforeChunks = Object.fromEntries(Object.entries(beforeGround.chunks).map(([k, v]) => [k, v.slice()]))
    const expectedKeys = ['-1,0', '0,0', '0,1', '1,0']
    assert.deepEqual(Object.keys(beforeChunks).sort(), expectedKeys)

    // 3. Apply Water-to-Lava mutator across the FULL layer.area (starting at column -128, row 0)
    const mutHost = new HeldBakeHost(expanded)
    const area = expLayer.area
    const mutGraph = { ...readRecipe('src/shared/mapGen/recipes/mutate-water-to-lava.maprecipe'), width: area.columns, height: area.rows }
    const { source: mutSource } = await graphSource(mutGraph, {
      env: {
        seed: seedNumber(mutGraph.seed),
        givenReader: {
          key: 'm2:ground',
          read: async (subArea) => {
            const mapArea = {
              column: area.column + subArea.column,
              row: area.row + subArea.row,
              columns: subArea.columns,
              rows: subArea.rows
            }
            return {
              kind: 'map',
              map: readOrSynthesizeMapWindow(
                mapArea,
                readMadeWindow(expLayer.made, mapArea.column, mapArea.row, mapArea.columns, mapArea.rows),
                (c, r) => tileAt(beforeGround, c, r),
                expanded.tilesets,
                () => atlas
              )
            }
          }
        }
      },
      cache: new BoundedGraphCache(),
      gathered: new Map()
    })
    assert.ok(mutSource)

    await placeInBatches(
      mutHost.outline,
      { source: mutSource, column: area.column, row: area.row, into: baseLayer.id, tileset, terrain, changing: true },
      mutHost,
      4,
      null
    )

    const mutated = mutHost.map()
    const mutLayer = mutated.layers[0]
    assert.equal(mutLayer.kind, 'map')
    const afterGround = tileLayersIn(mutLayer.layers)[0]

    const changedChunks = expectedKeys.filter((key) => {
      const a = beforeChunks[key]
      const b = afterGround.chunks[key]
      return a && b && a.some((v, i) => v !== b[i])
    })
    assert.deepEqual(changedChunks.sort(), expectedKeys, `Expected ALL chunks (${expectedKeys.join(', ')}) to mutate, got: [${changedChunks.join(', ')}]`)
  })
})
