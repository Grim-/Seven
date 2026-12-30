import './support/viteGlob'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { it } from 'node:test'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'seven-object-library-'))
process.env.SEVEN_HOME = home
process.env.SEVEN_APP = path.join(home, 'app')
process.env.SEVEN_MACHINE = path.join(home, 'machine')

// Loaded only once SEVEN_HOME points at the temp folder: it reaches the engine, which picks its data folder when loaded.
const { dataRoot } = await import('../src/engine/util/paths')
const { mapObjectsStore } = await import('../src/engine/mapObjects/store')
const { pendingConversions, runConversions } = await import('../src/engine/conversions')

/** Each conversion that works on stored pieces, with an object only it has work on. */
const OLD: Record<string, unknown[]> = {
  'body-pieces-v1': [{ type: 'destructible' }, { type: 'flammable' }],
  'progression-pieces-v1': [{ type: 'skills' }],
  'trait-reactions-v1': [{ type: 'reaction', signal: 'OnHurt', comps: [] }],
  'loose-traits-v1': [{ type: 'trait', id: 'ward', comps: [] }],
  'condition-groups-v1': [{ type: 'lockable', when: [{ type: 'all', of: [] }] }],
  'run-storyboard-v1': [{ type: 'effects', comps: [{ type: 'action.useTriggerAction', action: 'pull' }] }],
  'merged-pieces-v1': [{ type: 'world_effects', comps: [] }]
}

it('every conversion of stored pieces also brings the saved map objects forward', async () => {
  const file = path.join(dataRoot, 'mapObjects.json')
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.writeFileSync(file, JSON.stringify(Object.entries(OLD).map(([id, comps]) => ({ id, name: id, image: `${id}.png`, size: { w: 48, h: 16 }, description: 'kept', tags: ['old'], comps }))))
  const pending = pendingConversions()
  for (const id of Object.keys(OLD)) assert.ok(pending.find((p) => p.id === id)?.affects.some((a) => a.startsWith('mapObjects.json')), `${id} finds the library`)

  await runConversions(pending.map((p) => p.id))
  assert.deepEqual(pendingConversions(), [], 'nothing is left to ask for')
  const types = (id: string): string[] => (mapObjectsStore.list().find((o) => o.name === id)?.comps ?? []).map((c) => c.type)
  assert.deepEqual(types('body-pieces-v1'), ['body', 'traits'])
  assert.deepEqual(types('progression-pieces-v1'), ['progression'])
  assert.deepEqual(types('trait-reactions-v1'), ['traits'])
  assert.deepEqual(types('loose-traits-v1'), ['traits'])
  assert.deepEqual(types('merged-pieces-v1'), ['effects'])
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>[]
  assert.equal(raw.length, Object.keys(OLD).length)
  for (const o of raw) assert.deepEqual([o.image, o.size, o.description, o.tags], [`${o.name}.png`, { w: 48, h: 16 }, 'kept', ['old']])
})
