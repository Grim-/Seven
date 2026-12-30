/**
 * Automated proofs for Plan 20 (Smooth Map & World Painting Tools):
 * `npx tsx --tsconfig tsconfig.node.json --test scripts/test-smooth-map-tools.ts`
 */
import './support/viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { SpriteAtlasMeta } from '../src/shared/spriteAtlas'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-smooth-map-tools-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { coalescedEventsOf, stepPointsAlong, StrokeSession } = await import('../src/renderer/src/components/maps/tools/StrokeSession')
const { CommandHistory } = await import('../src/renderer/src/lib/commandHistory')
const { sameStoredPart } = await import('../src/shared/mapLayers/heldMap')
const { blendTerrainOfTile, pictureBlendTable } = await import('../src/shared/tilesetBlend')
const { paintMade } = await import('../src/shared/mapGen/paintMade')
const { storeMade, readMadeWindow } = await import('../src/shared/mapGen/storedMap')
const { blankMap } = await import('../src/shared/graphTypes')
const { registerMapGenBiome, registerMapGenMaterial } = await import('../src/shared/extensions/mapGen/materials')
const { propOffsetForAnchor, propPivotOf, snapAnchorPoint } = await import('../src/renderer/src/components/maps/tools/propPlacement')
const { placedProp } = await import('../src/renderer/src/components/maps/tools/MapTool')
const { ANY_ZOOM, mapThingKey, objectCenter, PROP_THING, TRIGGER_THING, withoutThingLinks } = await import('../src/shared/maps')
const { completeMapHolding, mapSpace, mapSpaces, thingsInSpaces } = await import('../src/shared/mapLayers/completeMap')
const { TileWriter } = await import('../src/shared/mapLayers/tileGrid')
const { tileNumber } = await import('../src/shared/mapLayers/chunk')
const { carryOwners } = await import('../src/shared/game/cellEdits')
const { area: ringArea } = await import('../src/shared/game/cellRings')
const { withCells } = await import('../src/shared/game/cells/chunks')
const { MapCells } = await import('../src/shared/game/cells/MapCells')
const { moveMapBorder, splitMapCellsAlong, withCellEdit } = await import('../src/shared/game/cells/mapCellEdits')
const { migrateUseLinksToSpaces } = await import('../src/engine/conversions/defs/spaceLinks')

test('StrokeSession coalesces rAF frames, serializes async chunk batches, and guards mid-stroke abort', async () => {
  const frames: (() => void)[] = []
  let nextId = 1
  const session = new StrokeSession({
    requestFrame: (cb) => {
      frames.push(cb)
      return nextId++
    },
    cancelFrame: () => {
      frames.length = 0
    }
  })

  // Coalesced hardware pointer extraction
  const coalesced = coalescedEventsOf({
    clientX: 30,
    clientY: 40,
    getCoalescedEvents: () => [
      { clientX: 10, clientY: 10 },
      { clientX: 20, clientY: 25 },
      { clientX: 30, clientY: 40 }
    ]
  })
  assert.equal(coalesced.length, 3)

  // Even stepping along fast pointer jumps leaves zero gaps larger than stepPx
  const steps = stepPointsAlong({ x: 0, y: 0 }, { x: 100, y: 0 }, 16)
  assert.ok(steps.length >= 6)
  assert.deepEqual(steps[steps.length - 1], { x: 100, y: 0 })
  for (let i = 1; i < steps.length; i++) {
    assert.ok(steps[i]!.x - steps[i - 1]!.x <= 17)
  }

  // rAF coalescing + ordered async execution
  const log: string[] = []
  session.begin()
  session.schedule(async () => {
    log.push('raf-1-start')
    await new Promise((r) => setTimeout(r, 5))
    log.push('raf-1-end')
  })
  // Second schedule before rAF fires is coalesced into the single scheduled frame
  session.schedule(() => {
    log.push('raf-duplicate')
  })
  assert.equal(frames.length, 1)
  frames.shift()!()
  await session.finish(
    () => {
      log.push('final-batch')
    },
    () => {
      log.push('commit')
    }
  )
  assert.deepEqual(log, ['raf-1-start', 'raf-1-end', 'final-batch', 'commit'])

  // Mid-stroke abort cancels pending rAF and prevents late queued work from running
  const abortedLog: string[] = []
  session.begin()
  session.schedule(() => {
    abortedLog.push('should-not-run')
  })
  await session.abort(() => {
    abortedLog.push('rolled-back')
  })
  assert.deepEqual(abortedLog, ['rolled-back'])
})

test('CommandHistory.abort rolls back an aborted live stroke without polluting undo or redo stacks', () => {
  let state = 'initial'
  const history = new CommandHistory({ maxDepth: 10 })
  const cmd = {
    label: 'Paint stroke',
    execute: () => {
      state = 'painted'
    },
    undo: () => {
      state = 'initial'
    }
  }
  state = 'painted'
  history.record(cmd)
  assert.equal(history.getSnapshot().canUndo, true)
  history.abort(cmd)
  assert.equal(state, 'initial')
  assert.equal(history.getSnapshot().canUndo, false)
  assert.equal(history.getSnapshot().canRedo, false)
})

test('sameStoredPart compares 16,384-element numeric and typed chunk arrays structurally without JSON.stringify', () => {
  const a = Array.from({ length: 16384 }, (_, i) => i % 17)
  const b = Array.from({ length: 16384 }, (_, i) => i % 17)
  const c = [...b]
  c[16383] = 999

  assert.equal(sameStoredPart({ tiles: a, meta: { ok: true } }, { tiles: b, meta: { ok: true } }), true)
  assert.equal(sameStoredPart({ tiles: a, meta: { ok: true } }, { tiles: c, meta: { ok: true } }), false)

  const f1 = new Float32Array([0.25, Number.NaN, 1.5])
  const f2 = new Float32Array([0.25, Number.NaN, 1.5])
  const f3 = new Float32Array([0.25, 0, 1.5])
  assert.equal(sameStoredPart(f1, f2), true, 'NaN slots in StoredMap Float32Arrays match identically')
  assert.equal(sameStoredPart(f1, f3), false)
})

test('blendTerrainOfTile and paintMade map Wang transition tiles to primary terrain with 0 warning issues', () => {
  registerMapGenMaterial({
    id: 'test_grass',
    label: 'Grass',
    description: 'Grass',
    tags: [],
    code: 701,
    color: [0.2, 0.8, 0.2, 1]
  })
  registerMapGenMaterial({
    id: 'test_sand',
    label: 'Sand',
    description: 'Sand',
    tags: [],
    code: 702,
    color: [0.9, 0.8, 0.4, 1]
  })
  registerMapGenBiome({
    id: 'test_plains',
    label: 'Plains',
    description: 'Plains',
    edge: 'test_grass',
    code: 701,
    rules: [
      { id: 'r_sand', label: 'Sand', material: 'test_sand', when: [{ field: 'moisture', lt: 0.3 }] },
      { id: 'r_grass', label: 'Grass', material: 'test_grass', when: [{ field: 'moisture', gte: 0.3 }] }
    ]
  })

  const atlas: SpriteAtlasMeta = {
    mode: 'grid',
    margin: 0,
    spacing: 0,
    bleedInset: 0,
    sprites: [],
    materialTerrains: { test_grass: 'Grass', test_sand: 'Sand' },
    blend: {
      terrains: [{ name: 'Grass' }, { name: 'Sand' }],
      corners: {
        0: [0, 0, 0, 0],
        1: [1, 1, 1, 1],
        10: [1, 1, 1, 0], // dual-grid bottom-right (`own`) corner is Grass (0)
        11: [0, 0, 0, 1] // dual-grid bottom-right (`own`) corner is Sand (1)
      }
    }
  }
  const table = pictureBlendTable(atlas)
  assert.equal(blendTerrainOfTile(table, 0), 0)
  assert.equal(blendTerrainOfTile(table, 10), 0)
  assert.equal(blendTerrainOfTile(table, 11), 1)

  const rawMade = blankMap(8, 8, 1)
  rawMade.channels.moisture = new Float32Array(64).fill(0.5)
  rawMade.biome.id.fill(701)
  rawMade.biome.main.fill(701)
  rawMade.tiles.fill(701)

  const area = { column: 0, row: 0, columns: 8, rows: 8 }
  let ground = { id: 'g1', name: 'Ground', kind: 'tiles' as const, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM, chunks: {} }
  const writer = new TileWriter(ground, area)
  // Paint solid Sand (gid 2 -> local 1) and Wang transition tile (gid 12 -> local 11 -> Sand)
  writer.set(2, 2, 2)
  writer.set(3, 2, 12)
  ground = writer.done(ground)

  const spaceLayer = {
    ...completeMapHolding('Main', area, [ground]),
    made: storeMade({ map: rawMade, anchors: null, terrains: { test_grass: 'Grass', test_sand: 'Sand' }, goBetween: false, name: 'Main' })
  }
  const map = {
    id: 'm1',
    name: 'Test',
    tile: { w: 32, h: 32 },
    tilesets: [{ id: 'ts1', name: 'Overworld', image: 'ow.png', first: 1, tile: { w: 32, h: 32 }, columns: 16, count: 32, margin: 0, spacing: 0 }],
    layers: [spaceLayer],
    updatedAt: 0
  }

  const res = paintMade(map, 'g1', [tileNumber(2, 2), tileNumber(3, 2)], () => atlas)
  assert.deepEqual(res.issues, [], 'Wang transition tiles produce zero false warning issues')
  const updatedSpace = mapSpaces(res.map)[0]!
  const win = readMadeWindow(updatedSpace.made, 0, 0, 8, 8)!
  assert.ok(win)
  assert.equal(win.made.map.tiles[2 * 8 + 2], 702)
  assert.equal(win.made.map.tiles[2 * 8 + 3], 702, 'Wang transition tile updated StoredMap cell to Sand')
})

test('propPlacement centers placedProp on pivot/center and snaps boxed props to tile grid with Alt inversion', () => {
  const prop = {
    id: 'crate',
    name: 'Crate',
    category: 'Containers' as const,
    description: 'Wooden crate',
    image: 'asset-crate#slice_a',
    size: { w: 32, h: 32 },
    collision: 'solid',
    comps: []
  }
  // Default center (0.5, 0.5): placing at (100, 200) puts top-left at (84, 184) so objectCenter is (100, 200)
  const centered = placedProp({ prop, template: 'built-in:crate', at: { x: 100, y: 200 }, scale: 1, rotation: 0, flip: false })
  assert.deepEqual(centered.offset, { x: 84, y: 184 })
  assert.deepEqual(objectCenter(centered), { x: 100, y: 200 })

  // Custom bottom-center sprite pivot (0.5, 1.0)
  const pivot = propPivotOf('asset-crate#slice_a', () => ({
    mode: 'manual',
    margin: 0,
    spacing: 0,
    bleedInset: 0,
    sprites: [{ id: 'slice_a', name: 'Crate', x: 0, y: 0, w: 32, h: 32, pivot: { x: 0.5, y: 1 } }]
  }))
  assert.deepEqual(pivot, { x: 0.5, y: 1 })
  assert.deepEqual(propOffsetForAnchor({ x: 64, y: 96 }, { w: 32, h: 32 }, 1, pivot), { x: 48, y: 64 })

  // Grid snap ON: 32x32 prop at raw (41, 70) snaps top-left to (32, 64) -> center anchor (48, 80)
  const snapped = snapAnchorPoint({ x: 41, y: 70 }, { w: 32, h: 32 }, true, false, { size: { w: 32, h: 32 }, scale: 1 })
  assert.deepEqual(snapped, { x: 48, y: 80 })
  // Holding Alt temporarily disables grid snap
  const freeWithAlt = snapAnchorPoint({ x: 41, y: 70 }, { w: 32, h: 32 }, true, true, { size: { w: 32, h: 32 }, scale: 1 })
  assert.deepEqual(freeWithAlt, { x: 41, y: 70 })
  // Grid snap OFF + holding Alt temporarily enables grid snap
  const snappedWithAlt = snapAnchorPoint({ x: 41, y: 70 }, { w: 32, h: 32 }, false, true, { size: { w: 32, h: 32 }, scale: 1 })
  assert.deepEqual(snappedWithAlt, { x: 48, y: 80 })
})

test('splitMapCellsAlong splits multiple cells from outside-to-outside and borderPoint pulls a new edge bend', () => {
  const cellBox = (id: string, x: number, y: number, w: number, h: number) => ({
    id,
    domain: 'land' as const,
    site: { x: x + w / 2, y: y + h / 2 },
    outline: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h }
    ],
    holes: []
  })
  const cells = withCells(
    { version: 3, parameters: { spacing: 50, chunkWidth: 1000, chunkHeight: 1000 }, chunks: {} },
    [cellBox('left', 0, 0, 50, 50), cellBox('right', 50, 0, 50, 50)]
  )
  const area = { column: 0, row: 0, columns: 8, rows: 8 }
  const spaceLayer = { ...completeMapHolding('World', area, []), cells }
  const baseMap = { id: 'w', name: 'World', tile: { w: 16, h: 16 }, tilesets: [], layers: [spaceLayer], updatedAt: 0 }
  const space = mapSpace(baseMap, spaceLayer.id)

  // Cut starting 15px left of `left` and ending 15px right of `right`: both cells split in one step!
  const splitEdit = splitMapCellsAlong(space, { x: -15, y: 25 }, { x: 115, y: 25 })
  assert.deepEqual([...splitEdit.removed].sort(), ['left', 'right'])
  assert.equal(splitEdit.made.length, 4)

  // Region ownership carries cleanly to each cell's own split halves via `parentOf`
  const nextOwners = carryOwners({ left: 'kingdom_west', right: 'duchy_east' }, splitEdit)
  const westCells = Object.entries(nextOwners).filter(([, r]) => r === 'kingdom_west')
  const eastCells = Object.entries(nextOwners).filter(([, r]) => r === 'duchy_east')
  assert.equal(westCells.length, 2)
  assert.equal(eastCells.length, 2)

  // Edge-bend pull: `borderPoint` finds midpoint (50, 25) on the shared vertical edge between `left` and `right`
  const reader = MapCells.of(space)
  const hit = reader.borderPoint({ x: 51, y: 25 }, 8)
  assert.ok(hit)
  assert.equal(hit.isCorner, false)
  assert.deepEqual(hit.point, { x: 50, y: 25 })

  const bendEdit = moveMapBorder(space, hit.point, { x: 60, y: 25 })
  const bentMap = withCellEdit(baseMap, bendEdit)
  const bentReader = MapCells.of(mapSpace(bentMap, spaceLayer.id))
  const bentLeft = bentReader.find('left')!
  const bentRight = bentReader.find('right')!
  assert.ok(bentLeft && bentRight, 'both cells preserve their original IDs')
  assert.equal(bentLeft.outline.length, 5, 'shared straight edge gained the pulled bend vertex')
  const totalArea = Math.abs(ringArea(bentLeft.outline)) / 2 + Math.abs(ringArea(bentRight.outline)) / 2
  assert.equal(totalArea, 5000, 'total territory area is conserved')
})

test('migrateUseLinksToSpaces routes legacy WorldMapUse.links onto their spaces and withoutThingLinks cleans deleted ends', () => {
  const prop1 = {
    id: 'lever_1',
    name: 'Lever',
    kind: 'object' as const,
    visible: true,
    opacity: 1,
    offset: { x: 32, y: 32 },
    zoom: ANY_ZOOM,
    image: '',
    size: { w: 32, h: 32 },
    scale: 1,
    rotation: 0
  }
  const trig2 = {
    id: 'trap_2',
    name: 'Trap',
    shape: { kind: 'box' as const, x: 0, y: 0, w: 64, h: 64 },
    fires: 'enter' as const,
    once: false,
    conditions: [],
    targets: []
  }
  const floor1 = completeMapHolding('Floor 1', { column: 0, row: 0, columns: 10, rows: 10 }, [prop1])
  const floor2 = { ...completeMapHolding('Floor 2', { column: 0, row: 0, columns: 10, rows: 10 }, []), triggers: [trig2] }
  const map = { id: 'dungeon', name: 'Dungeon', tile: { w: 32, h: 32 }, tilesets: [], layers: [floor1, floor2], updatedAt: 0 }

  const wires = [
    {
      id: 'w1',
      from: mapThingKey(PROP_THING, 'lever_1'),
      to: mapThingKey(PROP_THING, 'door_1'),
      signal: 'pulled',
      act: { type: 'signal', signal: 'open' }
    },
    {
      id: 'w2',
      from: mapThingKey(TRIGGER_THING, 'trap_2'),
      to: mapThingKey(PROP_THING, 'spikes_2'),
      signal: 'fired',
      act: { type: 'signal', signal: 'fire' }
    }
  ]

  const migrated = migrateUseLinksToSpaces(map, wires)
  const [s1, s2] = mapSpaces(migrated)
  assert.deepEqual(s1!.links?.map((w) => w.id), ['w1'])
  assert.deepEqual(s2!.links?.map((w) => w.id), ['w2'])
  assert.equal(thingsInSpaces(migrated, 'links').length, 2)

  // Removing `lever_1` strips its wire cleanly
  const cleaned = withoutThingLinks(s1!, [mapThingKey(PROP_THING, 'lever_1')])
  assert.deepEqual(cleaned.links, [])
})

test('all 9 modular brush shapes and geometric/lasso paint shapes rasterize cleanly inside bounds', async () => {
  await Promise.all([
    import('../src/shared/extensions/brushes/defs/SquareBrush'),
    import('../src/shared/extensions/brushes/defs/CircleBrush'),
    import('../src/shared/extensions/brushes/defs/DiamondBrush'),
    import('../src/shared/extensions/brushes/defs/OrganicBlobBrush'),
    import('../src/shared/extensions/brushes/defs/SprayBrush'),
    import('../src/shared/extensions/brushes/defs/RingBrush'),
    import('../src/shared/extensions/brushes/defs/DitherBrush'),
    import('../src/shared/extensions/brushes/defs/RidgeBrush'),
    import('../src/shared/extensions/brushes/defs/CrossBrush')
  ])
  const { listBrushShapes, brushShapeOf } = await import('../src/shared/extensions/brushes')
  const { areaFrom0, areaHolds } = await import('../src/shared/mapLayers/area')
  const { tileOf } = await import('../src/shared/mapLayers/chunk')
  const { ellipseTiles, hollowEllipseTiles, hollowRectTiles, polygonFillTiles } = await import(
    '../src/renderer/src/components/maps/paintShapes'
  )

  const ids = listBrushShapes().map((s) => s.id)
  for (const expected of ['square', 'circle', 'diamond', 'organic', 'spray', 'ring', 'dither', 'ridge', 'cross']) {
    assert.ok(ids.includes(expected), `brush shape ${expected} is registered`)
    const shape = brushShapeOf(expected)!
    const single = new Set<number>()
    const bounds = areaFrom0(16, 16)
    shape.sampleInto(single, 8, 8, 1, bounds, { falloff: 0, density: 1, seed: 42 })
    assert.equal(single.size, 1, `${expected} size 1 always covers the center tile`)

    const medium = new Set<number>()
    shape.sampleInto(medium, 8, 8, 7, bounds, { falloff: 0, density: 1, seed: 42 })
    assert.ok(medium.size > 1 && medium.size <= 49, `${expected} size 7 samples a non-trivial footprint (${medium.size})`)
    for (const t of medium) {
      const [c, r] = tileOf(t)
      assert.ok(areaHolds(bounds, c, r), `${expected} stays clipped to bounds`)
    }
  }

  // Hollow rectangle: 6×5 outer box with wall thickness 1 => 6*5 - 4*3 = 18 perimeter tiles
  const bounds = areaFrom0(20, 20)
  const wall1 = hollowRectTiles(2, 3, 7, 7, 1, bounds)
  assert.equal(wall1.length, 18)
  assert.ok(!wall1.includes(tileNumber(4, 5)), 'interior of hollow rect is unpainted')

  // Filled vs hollow ellipse
  const filledOval = ellipseTiles(2, 2, 10, 8, bounds)
  const ringOval = hollowEllipseTiles(2, 2, 10, 8, 1, bounds)
  assert.ok(filledOval.length > ringOval.length && ringOval.length >= 16)
  assert.ok(filledOval.includes(tileNumber(6, 5)), 'filled ellipse includes center')
  assert.ok(!ringOval.includes(tileNumber(6, 5)), 'hollow ellipse leaves center empty')

  // Concave L-shaped polygon lasso fill
  const concaveL = polygonFillTiles(
    [
      { col: 2, row: 2 },
      { col: 7, row: 2 },
      { col: 7, row: 4 },
      { col: 4, row: 4 },
      { col: 4, row: 8 },
      { col: 2, row: 8 }
    ],
    bounds
  )
  assert.ok(concaveL.includes(tileNumber(3, 3)), 'upper arm interior filled')
  assert.ok(concaveL.includes(tileNumber(3, 7)), 'vertical stem interior filled')
  assert.ok(!concaveL.includes(tileNumber(6, 7)), 'concave notch outside L loop stays empty')
})

test('multi-terrain weighted mix and Replace terrain family matching work seamlessly with Wang auto-tiling', async () => {
  const { applyWangPaint, rectTiles, terrainFamilyKey } = await import('../src/renderer/src/components/maps/wangAutoTile')
  const { areaFrom0 } = await import('../src/shared/mapLayers/area')
  const { tileAt } = await import('../src/shared/mapLayers/tileGrid')

  // Atlas with 3 Wang terrains: Grass (0), Dirt_Tan (1), Cobble (2)
  const corners: Record<number, [number, number, number, number]> = {}
  let id = 0
  for (let tl = 0; tl < 3; tl++) {
    for (let tr = 0; tr < 3; tr++) {
      for (let bl = 0; bl < 3; bl++) {
        for (let br = 0; br < 3; br++) {
          corners[id++] = [tl, tr, bl, br]
        }
      }
    }
  }
  const atlas: SpriteAtlasMeta = {
    mode: 'grid',
    margin: 0,
    spacing: 0,
    bleedInset: 0,
    sprites: [],
    blend: {
      terrains: [{ name: 'Grass' }, { name: 'Dirt_Tan' }, { name: 'Cobble' }],
      corners
    }
  }
  const table = pictureBlendTable(atlas)
  const area = areaFrom0(12, 12)
  const grassGid = (table.solid['0']![0] ?? 0) + 1
  const dirtGid = (table.solid['1']![0] ?? 0) + 1
  const cobbleGid = (table.solid['2']![0] ?? 0) + 1

  let layer = { id: 'ground', name: 'Ground', kind: 'tiles' as const, visible: true, opacity: 1, offset: { x: 0, y: 0 }, zoom: ANY_ZOOM, chunks: {} }

  // Paint a 50/50 multi-terrain mix of Grass + Dirt across 8×8
  const allTiles = rectTiles(0, 0, 7, 7, area)
  layer = applyWangPaint({
    layer,
    area,
    firstGid: 1,
    tiles: allTiles,
    paintGid: grassGid,
    paintMix: [
      { gid: grassGid, share: 1 },
      { gid: dirtGid, share: 1 }
    ],
    seed: 99,
    table
  })

  let grassCount = 0
  let dirtCount = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const fam = terrainFamilyKey(tileAt(layer, c, r), 1, table)
      if (fam === 'fam:grass') grassCount++
      if (fam === 'fam:dirt') dirtCount++
    }
  }
  assert.ok(grassCount >= 15 && dirtCount >= 15, `multi-terrain mix rolled both terrains (${grassCount} grass, ${dirtCount} dirt)`)

  // Replace mode filter: capture matcher on a Dirt tile and replace ONLY Dirt with Cobble across the 8×8 patch
  const { tileOf } = await import('../src/shared/mapLayers/chunk')
  const dirtTargets = allTiles.filter((t) => {
    const [c, r] = tileOf(t)
    return terrainFamilyKey(tileAt(layer, c, r), 1, table) === 'fam:dirt'
  })
  assert.equal(dirtTargets.length, dirtCount)
  const replaced = applyWangPaint({ layer, area, firstGid: 1, tiles: dirtTargets, paintGid: cobbleGid, table })
  let remainingDirt = 0
  let cobbleCount = 0
  let keptGrass = 0
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const fam = terrainFamilyKey(tileAt(replaced, c, r), 1, table)
      if (fam === 'fam:dirt') remainingDirt++
      if (fam === 'fam:Cobble') cobbleCount++
      if (fam === 'fam:grass') keptGrass++
    }
  }
  assert.equal(remainingDirt, 0, 'all Dirt tiles were replaced')
  assert.equal(cobbleCount, dirtCount, 'every Dirt tile became Cobble')
  assert.equal(keptGrass, grassCount, 'every adjacent Grass tile stayed untouched')
})

test('Prop/Spawner lineScatterPoints and boxScatterPoints space rows and boxes accurately, and studio tools have 0 key clashes', async () => {
  const g = globalThis as Record<string, unknown>
  g.React = await import('react')
  if (!g.window) g.window = { location: { search: '' }, addEventListener: () => undefined, removeEventListener: () => undefined }
  if (!g.localStorage) g.localStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
  const { registerTransport, startTransport } = await import('../src/renderer/src/lib/transport')
  registerTransport(() => ({
    capabilities: {},
    allows: () => true,
    engine: async () => null as never,
    main: async () => null as never,
    on: () => () => undefined
  }))
  startTransport()
  const { boxScatterPoints, lineScatterPoints } = await import('../src/renderer/src/components/maps/tools/brushes/ScatterBrush')
  const { paintModeRegistry } = await import('../src/renderer/src/components/maps/tools/paintModes')
  await Promise.all([
    import('../src/renderer/src/components/maps/tools/defs/SelectTool'),
    import('../src/renderer/src/components/maps/tools/defs/PaintTool'),
    import('../src/renderer/src/components/maps/tools/defs/EraseTool'),
    import('../src/renderer/src/components/maps/tools/defs/CollisionTool'),
    import('../src/renderer/src/components/maps/tools/defs/PropTool'),
    import('../src/renderer/src/components/maps/tools/defs/SpawnerTool'),
    import('../src/renderer/src/components/maps/tools/defs/GenerateMapTool'),
    import('../src/renderer/src/components/maps/tools/defs/TriggerTool'),
    import('../src/renderer/src/components/maps/tools/defs/LinkTool'),
    import('../src/renderer/src/components/maps/tools/defs/SplitCellTool'),
    import('../src/renderer/src/components/maps/tools/defs/MergeCellsTool'),
    import('../src/renderer/src/components/maps/tools/defs/MoveBorderTool'),
    import('../src/renderer/src/components/maps/tools/defs/RegenerateCellsTool'),
    import('../src/renderer/src/components/maps/tools/defs/TrimMapTool'),
    import('../src/renderer/src/components/maps/tools/defs/RegionTool'),
    import('../src/renderer/src/components/maps/tools/defs/PlaceTool'),
    import('../src/renderer/src/components/maps/tools/defs/StampTool'),
    import('../src/renderer/src/components/maps/tools/defs/CharacterTool')
  ])
  const { canvasToolRegistryFor, toolKeybindId, toolKeyState } = await import('../src/renderer/src/components/canvasEditor/toolRegistry')
  const { MAP_STUDIO_TOOLS, SHARED_MAP_TOOLS, WORLD_STUDIO_TOOLS } = await import('../src/renderer/src/components/maps/tools/MapTool')
  const { ANY_STATE, keyClashes } = await import('../src/renderer/src/store/keybinds')

  // Line scatter: 0 -> 128 px horizontal at 32 px spacing => 5 evenly spaced points at 0, 32, 64, 96, 128 and 0 deg
  const row = lineScatterPoints({ x: 0, y: 16 }, { x: 128, y: 16 }, 32)
  assert.equal(row.angleDeg, 0)
  assert.deepEqual(row.points.map((p) => p.x), [0, 32, 64, 96, 128])

  // Vertical downward line => 90 deg
  const colLine = lineScatterPoints({ x: 16, y: 0 }, { x: 16, y: 96 }, 32)
  assert.equal(colLine.angleDeg, 90)
  assert.equal(colLine.points.length, 4)

  // Gridded box fill: 64×64 box at 32 px step => 3×3 = 9 lattice points
  const gridBox = boxScatterPoints({ x: 0, y: 0 }, { x: 64, y: 64 }, 32, true, 77)
  assert.equal(gridBox.length, 9)

  // Organic box scatter: deterministic across calls with the same stroke seed
  const organicA = boxScatterPoints({ x: 0, y: 0 }, { x: 128, y: 128 }, 32, false, 1234)
  const organicB = boxScatterPoints({ x: 0, y: 0 }, { x: 128, y: 128 }, 32, false, 1234)
  assert.ok(organicA.length >= 4)
  assert.deepEqual(organicA, organicB, 'organic box scatter stays steady across live drag frames')

  // All 11 paint modes are registered
  const modeIds = paintModeRegistry.list().map((m) => m.id)
  for (const id of ['brush', 'line', 'replace', 'rect', 'hollow-rect', 'ellipse', 'hollow-ellipse', 'lasso', 'fill', 'eyedropper', 'stamp']) {
    assert.ok(modeIds.includes(id), `paint mode ${id} is registered`)
  }

  // Paint, Erase, and Collision are shared across both Map Studio and World Studio
  const sharedIds = canvasToolRegistryFor(SHARED_MAP_TOOLS).list().map((t) => t.id)
  for (const id of ['paint', 'erase', 'collision', 'prop', 'spawner', 'trigger', 'link']) {
    assert.ok(sharedIds.includes(id), `tool ${id} is shared in SHARED_MAP_TOOLS`)
  }

  // Verify 0 keybind clashes in both Map Studio and World Studio
  for (const studioDomains of [MAP_STUDIO_TOOLS, WORLD_STUDIO_TOOLS]) {
    const tools = studioDomains.flatMap((d) => canvasToolRegistryFor(d).list())
    const actions = tools.flatMap((tool) => [
      ...(tool.shortcut ? [{ id: toolKeybindId(tool.id), state: ANY_STATE, run: () => undefined }] : []),
      ...tool.keys.map((k: { id: string; whileActive?: boolean; overridesAny?: boolean }) => ({
        id: toolKeybindId(tool.id, k.id),
        state: k.whileActive ? toolKeyState(tool.id) : ANY_STATE,
        ...(k.overridesAny ? { overridesAny: true } : {}),
        run: () => undefined
      }))
    ])
    assert.deepEqual(keyClashes(actions), [], `0 keybind clashes in ${studioDomains.join('+')}`)
  }
})
