import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import type { ComponentDef } from '../src/shared/game/core'
import './support/viteGlob'

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-preview-'))
process.env.SEVEN_HOME = tmpHome
after(() => fs.rmSync(tmpHome, { recursive: true, force: true }))

await import('../src/shared/game/components')
const { catalogData, catalogFrom, defTypes, starterDefs } = await import('../src/shared/game/defs')
await import('../src/modules/game/characters')
const { setEffectCatalog } = await import('../src/engine/effects/catalog')
const { previewObject } = await import('../src/engine/worlds/objectPreview')
const { objectLook, resolveObjectState, newObject } = await import('../src/shared/maps')

const cat = catalogFrom(catalogData(Object.fromEntries(defTypes().map((t) => [t.type, starterDefs(t)]))))
setEffectCatalog(() => cat)

const door: ComponentDef[] = [
  { type: 'lockable', dc: 15, keyItemId: 'shortsword' },
  { type: 'mind', persona: '' }
]

describe('object preview', () => {
  it('builds the object as Play spawns it, with its mind text and acts', () => {
    const got = previewObject({ name: 'Gate', comps: door })
    assert.match(got.whatYouAre ?? '', /You are a map object "Gate"/)
    assert.deepEqual(got.acts.map((a) => [a.id, a.available]), [['unlock', true], ['lock', false]])
    assert.equal(got.tried, null)
    assert.equal(previewObject({ name: 'Rock', comps: [] }).whatYouAre, null)
  })

  it('tries an act on the scratch copy and carries on from it', () => {
    const first = previewObject({ name: 'Gate', comps: door })
    const tried = previewObject({ name: 'Gate', comps: door, record: first.record, verb: 'unlock' })
    assert.ok(tried.tried)
    assert.equal(tried.tried.ok, false)
    assert.deepEqual(tried.acts.map((a) => [a.id, a.available]), [['unlock', true], ['lock', false]])
    const nothing = previewObject({ name: 'Gate', comps: door, record: tried.record, verb: 'dance' })
    assert.equal(nothing.tried, null)
  })
})

describe('object look', () => {
  it('a state changes the look; Play resolves the same look from flags', () => {
    const object = { ...newObject('Door', 'shut.png', { w: 32, h: 32 }, { x: 0, y: 0 }), states: [{ id: 'open', flag: 'door_open', image: 'open.png', opacity: 0.5 }] }
    assert.equal(objectLook(object, null).image, 'shut.png')
    assert.deepEqual(objectLook(object, object.states[0]), resolveObjectState(object, { door_open: true }))
    assert.equal(resolveObjectState(object, {}).activeRuleId, null)
  })
})
