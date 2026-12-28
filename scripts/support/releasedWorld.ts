import './viteGlob'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { MapLayerData, TileLayerData } from '../../src/shared/maps'

/**
 * Everything one release wrote (`scripts/baselines/releases/<version>`, made by that release's own code with
 * `makeReleaseData.mts`), brought up to date and checked against the old files thing by thing.
 */

type Loose = Record<string, any>
const byId = (list: Loose[]): Loose => Object.fromEntries(list.map((x) => [x.id, x]))

function newHome(): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-released-'))
  process.env.SEVEN_HOME = home
  process.env.SEVEN_APP = path.join(home, 'app')
  process.env.SEVEN_MACHINE = path.join(home, 'machine')
  return home
}

/** A home holding a copy of what the release wrote, and Seven pointed at it. Nothing of the engine may be loaded before this. */
export async function releaseHome(version: string) {
  const home = newHome()
  fs.cpSync(path.join(import.meta.dirname, '../baselines/releases', version), home, { recursive: true })
  return engineAt(home)
}

/** A home with nothing in it, to import into. */
export const emptyHome = () => engineAt(newHome())

async function engineAt(home: string) {
  const json = (file: string): Loose => JSON.parse(fs.readFileSync(path.join(home, file), 'utf8'))
  const { maps } = await import('../../src/engine/maps/store')
  const { worlds } = await import('../../src/engine/worlds/store')
  const { saves } = await import('../../src/engine/worlds/saves')
  const { storyboards } = await import('../../src/engine/worlds/storyboards')
  const conversions = await import('../../src/engine/conversions')
  return { home, json, maps, worlds, saves, storyboards, ...conversions }
}

/** Every tile, object, zone and spawner of the old flat `was` is on the one map layer of `now`, where it was. */
export async function sameMap(was: Loose, now: Loose) {
  const { mapSpaces } = await import('../../src/shared/mapLayers/completeMap')
  const { mapObjects } = await import('../../src/shared/maps')
  const { tileAt } = await import('../../src/shared/mapLayers/tileGrid')
  const ground = mapSpaces(now as any)[0] as MapLayerData
  assert.equal(ground.id, `${was.id}-ground`)
  assert.deepEqual(ground.area, { column: 0, row: 0, columns: Math.ceil(was.size.w / was.tile.w), rows: Math.ceil(was.size.h / was.tile.h) })
  assert.deepEqual(ground.layers.map((l) => [l.id, l.kind]), was.layers.map((l: Loose) => [l.id, l.kind]))
  for (const old of was.layers.filter((l: Loose) => l.kind === 'tiles')) {
    const layer = ground.layers.find((l) => l.id === old.id) as TileLayerData
    old.tiles.forEach((tile: number, i: number) => assert.equal(tileAt(layer, i % old.columns, Math.floor(i / old.columns)), tile, `tile ${i}`))
  }
  const objects = byId(mapObjects(now.layers) as Loose[])
  for (const old of mapObjects(was.layers)) for (const key of ['name', 'offset', 'image', 'size'] as const) assert.deepEqual(objects[old.id][key], (old as Loose)[key], `${old.id} ${key}`)
  assert.deepEqual((ground.spawners ?? []).map((s) => [s.id, s.at, s.monsterId]), was.spawners.map((s: Loose) => [s.id, s.at, s.monsterId]))
  return ground
}

export async function proveRelease(version: string) {
  const { json, maps, worlds, saves, storyboards, pendingConversions, runConversions, backupConversions } = await releaseHome(version)
  const { wholeOf } = await import('./storedMaps')
  const readZip = await zipReader()
  const old = {
    maps: Object.fromEntries(['town', 'house', 'unused'].map((id) => [id, json(`maps/${id}.json`)])) as Record<string, Loose>,
    rows: json('worlds/vale/maps.json').maps as Loose[],
    save: json('saves/save_1.json')
  }
  const row = old.rows[0]
  const triggers = byId(row.triggers)

  test('nothing old can be opened empty or written over before it is converted', () => {
    assert.throws(() => maps.read('town'), /earlier Seven/)
    assert.throws(() => maps.outline('town'), /earlier Seven/)
    const save = saves.get('save_1')
    assert.throws(() => saves.write(save), /earlier Seven/)
    assert.deepEqual(json('saves/save_1.json'), old.save)
  })

  test('it is offered alone, its backup holds every old file, and it leaves nothing for itself', async () => {
    const [only, ...rest] = pendingConversions()
    assert.equal(only.id, 'released-worlds-v1')
    assert.deepEqual(rest, [])
    assert.equal(pendingConversions('faction-ranks')[0].id, only.id, 'another converter asked for by name waits for it too')
    const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'seven-backup-')), 'before.zip')
    backupConversions([only.id], zip)
    const kept = readZip(zip)
    for (const file of ['maps/town.json', 'maps/house.json', 'maps/unused.json', 'worlds/vale/maps.json', 'saves/save_1.json']) assert.deepEqual(kept[file], json(file), file)
    await runConversions([only.id])
    assert.ok(!pendingConversions().some((p) => p.id === only.id))
    // The rest run after it, on what it wrote.
    const after = pendingConversions().map((p) => p.id)
    if (after.length) await runConversions(after)
    assert.deepEqual(pendingConversions(), [])
  })

  test('every map keeps its tiles, objects and spawners where they were', async () => {
    for (const [id, was] of Object.entries(old.maps)) await sameMap(was, wholeOf(maps.read(id)!))
    for (const r of old.rows) await sameMap({ ...old.maps[r.map], ...r.instance }, wholeOf(worlds.mapRead('vale', r.map)!))
  })

  test('what the world changed is on its copy and not on the blueprint', async () => {
    const { mapSpaces } = await import('../../src/shared/mapLayers/completeMap')
    const own = mapSpaces(worlds.mapRead('vale', 'town')!.outline)[0]
    const template = mapSpaces(maps.read('town')!.outline)[0]
    assert.deepEqual(own.triggers?.map((t) => [t.id, t.name, t.shape, t.fires, t.once]), row.triggers.map((t: Loose) => [t.id, t.name, t.shape, t.fires, t.once]))
    assert.deepEqual(template.triggers?.map((t) => [t.id, t.shape]), old.maps.town.triggers.map((t: Loose) => [t.id, t.shape]))
    assert.notDeepEqual(own.triggers?.[0].shape, template.triggers?.[0].shape)
    const zones = row.shapes ?? row.instance.shapes
    for (const [place, shape] of Object.entries(zones)) assert.deepEqual(own.shapes?.[place], shape, place)
    if (row.spawns) assert.deepEqual(own.spawnPoints?.map((s) => [s.id, s.at]), Object.entries(row.spawns))
    const use = worlds.outlineUse('vale', 'town')!
    assert.deepEqual(use.layerGating, row.layerGating)
    assert.deepEqual(use.propGating, row.propGating)
    if (row.layers) assert.deepEqual([use.layers?.map((l) => l.id), use.layerOf], [row.layers.map((l: Loose) => l.id), row.layerOf])
    for (const link of row.links ?? []) assert.ok(use.links?.some((l) => l.id === link.id && l.from === link.from && l.to === link.to && l.signal && l.act), link.id)
  })

  test('each trigger does what it did, under the conditions it had', async () => {
    const { mapSpaces } = await import('../../src/shared/mapLayers/completeMap')
    for (const [world, outline] of [['vale', worlds.mapRead('vale', 'town')!.outline], ['', maps.read('town')!.outline]] as const) {
      for (const now of mapSpaces(outline)[0].triggers!) {
        const was = triggers[now.id]
        const needs = [...(was.needsItem ? [{ type: 'hasItem', id: was.needsItem }] : []), ...(was.needsFlag ? [{ type: 'storyFlag', key: was.needsFlag }] : []), ...(was.hiddenIfFlag ? [{ type: 'not', condition: { type: 'storyFlag', key: was.hiddenIfFlag } }] : [])]
        assert.deepEqual(now.conditions, needs, now.id)
        const boards = now.targets.map((t) => (t.kind === 'board' ? storyboards.get(world, t.boardId) ?? storyboards.get('vale', t.boardId) : null))
        assert.ok(boards.every(Boolean), `${now.id}: every Storyboard it runs is there`)
        assert.equal(boards.length, [was.setsFlag, was.type || was.storyboardId || was.graph, was.type ? null : was.comps?.length].filter(Boolean).length, now.id)
        const said = JSON.stringify(boards)
        for (const part of saidBy(was)) assert.ok(said.includes(JSON.stringify(part)), `${now.id} (${world || 'blueprint'}) still has ${JSON.stringify(part)}`)
      }
    }
  })

  test('a door leads where it led, and everyone in the save is where they were', () => {
    const doors = worlds.outlineUse('vale', 'town')!.entrances?.inn?.doors
    for (const door of row.entrances?.inn.doors ?? []) assert.deepEqual(doors?.find((d) => d.id === door.id), { ...door, destinationLayer: 'house-ground' })
    const save = saves.get('save_1') as Loose
    assert.deepEqual(save.stand.town.hero, { layer: 'town-ground', at: { x: 400, y: 500 } })
    assert.deepEqual(save.stand.house.friend, { layer: 'house-ground', at: { x: 120, y: 130 } })
    for (const key of ['flags', 'used', 'party', 'thingFlags', 'spawnerStates']) assert.deepEqual(save[key], old.save[key], key)
    if (old.save.respawn) assert.deepEqual(save.respawn, { ...old.save.respawn, layer: 'town-ground' })
    if (old.save.creatures) assert.deepEqual([Object.keys(save.npcs), save.stand.town['vale/npc/wolf_1'].at], [['wolf_1'], old.save.stand.town.wolf_1.at])
    if (old.save.objects) {
      const pieces = save.placed['placed:town:chest'].comps as Loose[]
      assert.equal(pieces.find((c) => c.type === 'container')!.state.gold, 12)
      assert.equal(pieces.find((c) => c.type === 'lockable')!.state.locked, false)
    }
    if (old.save.placeVisit) {
      // The party's one way back is now kept by each of them who is inside.
      const visit = old.save.placeVisit
      const inside = old.save.party.filter((who: string) => who in (old.save.stand[visit.map] ?? {}))
      assert.equal(save.placeVisit, undefined)
      assert.deepEqual(Object.keys(save.cameFrom ?? {}), inside)
      for (const who of inside) {
        const [step] = save.cameFrom[who]
        assert.deepEqual([step.map, step.layer, step.at], [visit.returns[0].map, 'town-ground', visit.returns[0].at])
        assert.deepEqual(step.to, { map: visit.map, place: visit.place })
      }
      assert.deepEqual(save.beings.ship.presence, { ...old.save.beings.ship.presence, layer: 'town-ground' })
      assert.deepEqual(save.beings.mate.presence, { ...old.save.beings.mate.presence, layer: 'house-ground' })
      assert.deepEqual([save.voyages.ship.course.end, save.voyages.ship.course.destinationLayer], [{ x: 10, y: 10 }, 'house-ground'])
    }
    saves.write(save as any)
  })

  test('regions cover the ground they covered', async () => {
    const { readCellLayer } = await import('../../src/engine/maps/chunkCells')
    const { MapCells } = await import('../../src/shared/game/cells/MapCells')
    const use = worlds.outlineUse('vale', 'town')! as Loose
    const cells = () => MapCells.from((readCellLayer(worlds.mapRead('vale', 'town')!, 'town-ground') as Loose).cells)
    const regionAt = (grid: ReturnType<typeof cells>, x: number, y: number) => use.cellRegions[grid.at({ x, y })?.id ?? '']
    if (row.instance?.subdivision) {
      const grid = cells()
      for (const cell of row.instance.subdivision.cells) assert.equal(regionAt(grid, cell.site.x, cell.site.y), row.cellRegions[cell.id], cell.id)
    }
    if (row.regionShapes && Object.keys(row.regionShapes).length) {
      const grid = cells()
      for (let x = 60; x < 640; x += 60) assert.equal(regionAt(grid, x, 160), 'north')
    }
  })

  test("bringing the copy up to its blueprint again takes the blueprint's changes and keeps the world's", async () => {
    const { mapSpaces } = await import('../../src/shared/mapLayers/completeMap')
    const outline = maps.outline('town')!
    const { outlineEdit } = await import('../../src/shared/mapLayers')
    const { changeLayer } = await import('../../src/shared/maps')
    const moved = { ...outline.map, layers: changeLayer(outline.map.layers, 'town-ground', (l) => ({ ...l, spawners: (l as MapLayerData).spawners!.map((s) => (s.id === 'guard' ? { ...s, at: { x: 700, y: 310 } } : s)) }) as any) }
    maps.saveParts(outlineEdit(outline, moved))
    worlds.refreshMap('vale', 'town', false)
    const own = mapSpaces(worlds.mapRead('vale', 'town')!.outline)[0]
    assert.deepEqual(own.spawners?.find((s) => s.id === 'guard')?.at, { x: 700, y: 310 }, "the blueprint's change came")
    assert.deepEqual(own.triggers?.map((t) => [t.id, t.shape]), row.triggers.map((t: Loose) => [t.id, t.shape]), "the world's triggers stayed")
    const whole = wholeOf(worlds.mapRead('vale', 'town')!)
    await sameMap({ ...old.maps.town, ...row.instance, spawners: old.maps.town.spawners.map((s: Loose) => (s.id === 'guard' ? { ...s, at: { x: 700, y: 310 } } : s)) }, whole)
  })
}

/** What an old trigger said or named, which has to be on the Storyboards it runs now. */
function saidBy(was: Loose): unknown[] {
  const v = was.values ?? {}
  const parts: Record<string, unknown[]> = {
    note: [v.text],
    give_item: [v.item, v.count, v.gold, v.text],
    change_map: [v.map, v.place],
    change_world: [v.world, v.map, v.place],
    check: [v.dc, v.question, v.passFlag, v.failFlag],
    rolled: v.options ?? [],
    shop: v.stock ?? [],
    effects: (v.effects ?? []).flatMap((e: Loose) => [e.type, e.flag])
  }
  return [...(parts[was.type] ?? []), was.setsFlag, ...(was.type ? [] : (was.comps ?? []).map((c: Loose) => c.flag)), ...(was.graph ? ['A voice'] : [])].filter((p) => p !== undefined && p !== '')
}

/** The JSON files in a zip archive, by name. */
async function zipReader() {
  const { ZipReader } = await import('../../src/engine/portability/archive')
  return (file: string): Record<string, unknown> => {
    const zip = ZipReader.open(file, 50 * 1024 * 1024)
    try {
      return Object.fromEntries(zip.names().filter((n) => n.endsWith('.json')).map((n) => [n, JSON.parse(zip.read(n)!.toString('utf8'))]))
    } finally {
      zip.close()
    }
  }
}
