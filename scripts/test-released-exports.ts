import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { emptyHome, sameMap } from './support/releasedWorld'

type Loose = Record<string, any>

const { maps, worlds, storyboards } = await emptyHome()
await import('../src/engine/library/defs/ops')
const { syncModuleKinds } = await import('../src/engine/library/moduleKinds')
syncModuleKinds(new Set(['world', 'game']), [])
const { portabilityImport } = await import('../src/engine/portability/index')
const { encodeJsonExport } = await import('../src/engine/portability/codec')
const { mapSpaces } = await import('../src/shared/mapLayers/completeMap')
const { wholeOf } = await import('./support/storedMaps')

/** What the release exported for its world: the maps it uses, then the world with its map rows as they were. */
function exported(version: string) {
  const read = (file: string): Loose => {
    const at = path.join(import.meta.dirname, 'baselines/releases', version, file)
    return fs.existsSync(at) ? JSON.parse(fs.readFileSync(at, 'utf8')) : {}
  }
  const rows = read('worlds/vale/maps.json').maps as Loose[]
  const own = rows.map((r) => read(`maps/${r.map}.json`))
  const world = {
    name: 'Vale', player: null, rules: '', tags: [], flags: {}, schema: read('worlds/vale/schema.json'), board: [], mapUses: rows,
    entities: { place: read('worlds/vale/place.json'), region: read('worlds/vale/region.json') }
  }
  const greeting = read('worlds/vale/storyboards/greeting.json')
  const entries = [
    ...(greeting.id ? [{ kind: 'storyboard', id: 'greeting', title: greeting.title, value: greeting, isDependency: true }] : []),
    ...own.map((m) => ({ kind: 'map', id: m.id, title: m.name, value: m })),
    { kind: 'world', id: 'vale', title: 'Vale', value: world }
  ]
  return { rows, own, text: encodeJsonExport({ about: { kind: 'world', label: 'World', title: 'Vale', also: [] }, entries, text: null, files: [], protection: 'none' }).toString('utf8') }
}

for (const version of ['1.0', '1.2.0', '1.2.5']) {
  test(`a world exported from ${version} comes in with its maps, triggers and doors`, async () => {
    const { rows, own, text } = exported(version)
    const done = await portabilityImport({ source: { text, name: 'vale.json' }, defaultMode: 'copy' })
    assert.deepEqual(done.skipped, [])
    const world = done.imported.find((i) => i.kind === 'world')!.id
    for (const [i, landed] of done.imported.filter((e) => e.kind === 'map').entries()) await sameMap(own[i], wholeOf(maps.read(landed.id)!))
    const uses = worlds.outlineUses(world)
    assert.equal(uses.length, rows.length)
    for (const [i, use] of uses.entries()) {
      await sameMap({ ...own[i], ...rows[i].instance }, wholeOf(worlds.mapRead(world, use.map)!))
      const triggers = mapSpaces(use.instance)[0].triggers ?? []
      assert.deepEqual(triggers.map((t) => [t.id, t.shape]), rows[i].triggers.map((t: Loose) => [t.id, t.shape]))
      for (const target of triggers.flatMap((t) => t.targets)) if (target.kind === 'board') assert.ok(storyboards.get(world, target.boardId) ?? storyboards.get('', target.boardId), target.boardId)
    }
    const town = uses[0]
    if (rows[0].cellRegions || rows[0].regionShapes) assert.ok(Object.values(town.cellRegions ?? {}).includes('north'))
    const door = town.entrances?.inn?.doors[0]
    if (rows[0].entrances) assert.equal(door?.destinationLayer, mapSpaces(uses[1].instance)[0].id)
    const blueprint = maps.outline(done.imported.find((e) => e.kind === 'map')!.id)!.map
    for (const target of mapSpaces(blueprint)[0].triggers!.flatMap((t) => t.targets)) if (target.kind === 'board') assert.ok(storyboards.get('', target.boardId), target.boardId)
  })
}
