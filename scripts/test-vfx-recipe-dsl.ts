import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import '../src/shared/graphTypes/defs/numbers'
import '../src/shared/graphTypes/defs/overTime'
import '../src/shared/graphTypes/defs/effects'
import '../src/shared/vfx/behaviors/GravityBehavior'
import '../src/shared/vfx/behaviors/DragBehavior'
import '../src/shared/vfx/behaviors/WindFieldBehavior'
import '../src/shared/vfx/behaviors/WindSwayBehavior'
import '../src/shared/vfx/behaviors/TurbulenceBehavior'
import '../src/shared/vfx/behaviors/VortexAttractorBehavior'
import '../src/shared/vfx/behaviors/SpinBehavior'
import '../src/shared/vfx/behaviors/AlignToVelocityBehavior'
import '../src/shared/vfx/behaviors/AccelerationBehavior'
import '../src/shared/vfx/behaviors/BouncePlaneBehavior'
import '../src/shared/vfx/behaviors/VelocityClampBehavior'
import '../src/shared/vfx/shapes/PointShape'
import '../src/shared/vfx/shapes/CircleRingShape'
import '../src/shared/vfx/shapes/BoxShape'
import '../src/shared/vfx/shapes/LineShape'
import '../src/shared/vfx/shapes/ConeShape'
import '../src/shared/vfx/shapes/SpiralShape'
import '../src/shared/vfx/shapes/PolygonPerimeterShape'
import '../src/shared/vfx/shapes/ScreenEdgeShape'
import '../src/shared/vfx/shapes/ViewportFillShape'
import '../src/shared/vfx/motion/LinearMotion'
import '../src/shared/vfx/motion/ArcMotion'
import '../src/shared/vfx/motion/BeamMotion'
import '../src/shared/vfx/motion/OrbitMotion'
import '../src/shared/vfx/nodes/defs/VfxRootNode'
import '../src/shared/vfx/nodes/defs/ParticleEmitterNode'
import '../src/shared/vfx/nodes/defs/RibbonTrailNode'
import '../src/shared/vfx/nodes/defs/LightGlowNode'
import '../src/shared/vfx/nodes/defs/ShockwaveRingNode'
import '../src/shared/vfx/nodes/defs/SpriteFlashNode'
import '../src/shared/vfx/nodes/defs/BeamBoltNode'
import '../src/shared/vfx/nodes/defs/DecalMarkNode'
import '../src/shared/vfx/nodes/defs/ScreenFxNode'
import '../src/shared/vfx/nodes/defs/AudioCueNode'
import '../src/shared/vfx/nodes/defs/SubEmitterNode'
import '../src/shared/vfx/nodes/defs/flow/DelayNode'
import '../src/shared/vfx/nodes/defs/flow/RepeatNode'
import '../src/shared/vfx/nodes/defs/flow/SequenceNode'
import '../src/shared/vfx/nodes/defs/flow/ChanceNode'
import '../src/shared/vfx/nodes/defs/flow/CooldownNode'
import '../src/shared/vfx/nodes/defs/values/ValueNodes'
import '../src/shared/vfx/nodes/defs/math/MathNodes'
import '../src/shared/vfx/nodes/defs/random/RandomNodes'
import { vfxNodeRegistry } from '../src/shared/extensions/vfx/nodes'
import { formatVfxRecipe, looksLikeVfxRecipe, parseVfxRecipe } from '../src/shared/graphTypes/vfxRecipeDsl'
import { runVfxGraph } from '../src/shared/vfx/graph/prefab'

const BUILTIN_DIR = path.resolve('src/shared/vfx/recipes/builtin')

describe('.vfxrecipe DSL — Built-in Migration & Round-Trip', () => {
  const files = fs.readdirSync(BUILTIN_DIR).filter((f) => f.endsWith('.vfxrecipe')).sort()

  it('has all 19 migrated & showcase built-in .vfxrecipe files', () => {
    assert.ok(files.length >= 19, `Expected >= 19 built-in recipes, found ${files.length}`)
  })

  for (const file of files) {
    it(`parses, runs, and round-trips ${file} cleanly`, async () => {
      const raw = fs.readFileSync(path.join(BUILTIN_DIR, file), 'utf8')
      assert.equal(looksLikeVfxRecipe(raw), true, `${file} should be detected as .vfxrecipe`)

      const parsed = parseVfxRecipe(raw, vfxNodeRegistry)
      assert.deepEqual(parsed.errors, [], `Parse errors in ${file}: ${parsed.errors.map((e) => e.message).join('; ')}`)
      assert.deepEqual(parsed.warnings, [], `Parse warnings in ${file}: ${parsed.warnings.map((w) => w.message).join('; ')}`)
      assert.ok(parsed.recipe)

      // Run through graph compiler
      const { prefab } = await runVfxGraph(parsed.recipe.graph)
      assert.ok(prefab.eventGraph, `${file} should produce a compiled eventGraph`)
      assert.ok(prefab.eventGraph.edges.length > 0, `${file} should have compiled event wires`)

      // Round-trip format -> parse
      const formatted = formatVfxRecipe(parsed.recipe.graph, vfxNodeRegistry)
      const reparsed = parseVfxRecipe(formatted, vfxNodeRegistry)
      assert.deepEqual(reparsed.errors, [], `Reparse errors in ${file}`)
      assert.ok(reparsed.recipe)
      assert.equal(reparsed.recipe.graph.nodes.length, parsed.recipe.graph.nodes.length)
      assert.equal(reparsed.recipe.graph.edges.length, parsed.recipe.graph.edges.length)
    })
  }

  it('strips Markdown code fences, auto-injects vfx_root, and warns defensively on unknown nodes', () => {
    const fenced = [
      '```vfxrecipe',
      '[meta]',
      'name = Fenced Spark',
      '[nodes]',
      'sparks: particle_emitter playMode=one_shot bursts=0:16 gravity=0,180',
      'mystery: nonexistent_node foo=1',
      '[wires]',
      'root.Start -> sparks.start',
      '```'
    ].join('\n')

    const res = parseVfxRecipe(fenced, vfxNodeRegistry)
    assert.equal(res.errors.length, 0)
    assert.ok(res.recipe)
    assert.ok(res.recipe.graph.nodes.some((n) => n.kind === 'vfx_root'))
    assert.ok(res.warnings.some((w) => w.message.includes('nonexistent_node')))
    assert.ok(res.warnings.some((w) => w.message.includes('Normalized port')))
    assert.equal(res.recipe.graph.edges[0].fromPort, 'start')
  })

  it('parses [assets] sidecar and inline data-URI declarations in both .vfxrecipe and .maprecipe', async () => {
    const { parseMapRecipeDsl } = await import('../src/shared/graphTypes/mapRecipeDsl')
    const vfxText = [
      '[meta]',
      'name = Custom Spark',
      '[assets]',
      'spark = spark.png',
      'rune = data:image/svg+xml;base64,PHN2Zy8+',
      '[nodes]',
      'root: vfx_root',
      'p1: particle_emitter playMode=one_shot sprite=asset:spark bursts=0:12',
      'd1: decal_mark playMode=one_shot sprite=asset:rune',
      '[wires]',
      'root.start -> p1.start',
      'root.start -> d1.start'
    ].join('\n')
    const vfxRes = parseVfxRecipe(vfxText, vfxNodeRegistry)
    assert.deepEqual(vfxRes.errors, [])
    assert.deepEqual(vfxRes.recipe?.assets, {
      spark: 'spark.png',
      rune: 'data:image/svg+xml;base64,PHN2Zy8+'
    })

    const mapText = [
      '[meta]',
      'name = Custom Mask Map',
      'size = 64',
      '[assets]',
      'island = island_mask.png',
      '[nodes]',
      'start = root(size=[64, 64])',
      'img = image_field(image="asset:island")',
      'out = map_output(layerName="Custom")',
      '[wires]',
      'start.out -> out.map'
    ].join('\n')
    const mapRes = parseMapRecipeDsl(mapText)
    assert.deepEqual(mapRes.errors, [])
    assert.deepEqual(mapRes.recipe?.assets, { island: 'island_mask.png' })
  })
})
