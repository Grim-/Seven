import './support/viteGlob'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-trigger-added-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

const { placedKey, thingIdOf } = await import('../src/shared/effects')
const { newTrigger, triggerSignalDef } = await import('../src/shared/game/triggers')
const { writeMapRef } = await import('../src/shared/mapGen/mapRef')
const { outlineEdit } = await import('../src/shared/mapLayers')
const { changeMapSpace, completeMapLayer } = await import('../src/shared/mapLayers/completeMap')
const { logicRecipeRegistry } = await import('../src/shared/extensions/logicBoards/recipes')
await import('../src/shared/game/logicBoards/recipes')
const { maps } = await import('../src/engine/maps/store')
const { worlds } = await import('../src/engine/worlds/store')
const { saves } = await import('../src/engine/worlds/saves')
const { runEffects } = await import('../src/engine/effects/run')
const { runLogicBoardLive } = await import('../src/engine/logicBoards/runner')
const { saveSheet, setGame } = await import('../src/engine/library/sheets')
const { defaultCharacterGameRecord } = await import('../src/engine/worlds/defaultGame')
const { addMap } = await import('./support/addMap')

const TILE = 32
const field = completeMapLayer('Field', 24, 24)
const template = maps.create('Meadow', { tile: { w: TILE, h: TILE }, layers: [field] })
const world = worlds.create('Vale').id
const MAP = (await addMap(world, template.id))!
const hero = saveSheet({ id: null, title: 'Mira', fields: [], values: {} }).id
setGame(hero, defaultCharacterGameRecord('Mira'))
saves.create(world, 'Run', false)
const now = () => saves.currentOrNull(world)!
const stand = (x: number) => ({ [hero]: { layer: field.id, at: { x: x * TILE, y: 5 * TILE } } })
saves.write({ ...now(), party: [hero], stand: { [MAP]: stand(3) } })
after(() => fs.rmSync(home, { recursive: true, force: true }))

/** Puts a new trigger on the world's map as World Studio does, with `where` standing. */
function addTrigger(where = now().stand[MAP]) {
  const made = newTrigger({ kind: 'box', x: 4 * TILE, y: 4 * TILE, w: 64, h: 64 }, { name: 'Trigger Zone', fires: 'enter' })
  const outline = worlds.mapOutline(world, MAP)!
  const instance = changeMapSpace(outline.use.instance, field.id, (s) => ({ ...s, triggers: [...(s.triggers ?? []), made] }))
  worlds.saveMapParts(world, { ...outline.use, stand: where, instance }, outlineEdit({ map: outline.use.instance, layers: outline.layers }, instance))
  return made
}
/** What walking into it does first. */
const walkInto = (made: ReturnType<typeof addTrigger>) => {
  const caster = { placed: { map: MAP, id: made.id } }
  return runEffects({ world, user: caster, target: caster, defs: [triggerSignalDef(made)], actorSheet: hero })
}

test('a trigger added while a save already stands on its map works the first time someone walks in', async () => {
  const made = addTrigger()
  assert.ok(now().placed[placedKey({ map: MAP, id: made.id })], 'in the save as soon as the map is saved')
  walkInto(made)

  const recipe = logicRecipeRegistry.get('meteor_strike')!
  const result = await runLogicBoardLive({
    worldId: world,
    boardId: 'meteor',
    board: recipe.build(world, 'meteor'),
    triggererId: hero,
    sourceId: thingIdOf({ placed: { map: MAP, id: made.id } }) ?? undefined,
    position: [5 * TILE, 5 * TILE],
    activeMapRef: writeMapRef({ kind: 'world', world, map: MAP })
  })
  assert.deepEqual(result.issues.map((i) => i.message), ['Nothing was written: this World has no Almanac.'], 'everything before its last step ran')
})

test('so does one saved together with a move, which writes the save before the map', () => {
  walkInto(addTrigger(stand(6)))
})

test('and one an earlier session left out of the save', () => {
  const made = addTrigger()
  const key = placedKey({ map: MAP, id: made.id })
  const { [key]: _gone, ...placed } = now().placed
  const file = path.join(home, 'saves', `${now().id}.json`)
  const at = [file, path.join(home, 'app', 'saves', `${now().id}.json`)].find((f) => fs.existsSync(f))
  assert.ok(at, 'the save file')
  fs.writeFileSync(at, JSON.stringify({ ...now(), placed }))
  saves.evict()
  worlds.emit('mapSaved', 'another-world', { id: MAP, layers: [] })
  assert.equal(now().placed[key], undefined)
  // A new session has looked at no map yet.
  const uses = worlds.usesFile(world)
  fs.utimesSync(uses, new Date(), new Date(Date.now() + 5000))
  walkInto(made)
  assert.ok(now().placed[key])
})
