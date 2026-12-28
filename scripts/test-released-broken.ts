import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { releaseHome } from './support/releasedWorld'

test('a map that cannot come across is left as it was and named, and everything else still comes', async () => {
  const { home, json, worlds, maps, pendingConversions, runConversions } = await releaseHome('1.2.5')
  const folder = path.join(home, 'worlds')
  // A second world listing one map twice: which of the two is meant can't be told.
  fs.cpSync(path.join(folder, 'vale'), path.join(folder, 'twice'), { recursive: true })
  const document = json('worlds/twice/maps.json')
  document.maps.push(document.maps[0])
  fs.writeFileSync(path.join(folder, 'twice/maps.json'), JSON.stringify(document))
  // A deleted map a world still lists: the release showed nothing for it either.
  const vale = json('worlds/vale/maps.json')
  vale.maps.push({ map: 'gone', stand: {}, triggers: [] })
  fs.writeFileSync(path.join(folder, 'vale/maps.json'), JSON.stringify(vale))

  const [only] = pendingConversions()
  assert.ok(only.affects.some((line) => line.includes('gone') && line.includes('already deleted')), 'what is lost is named before it runs')
  await assert.rejects(runConversions([only.id]), /town: its map id is missing, invalid or used twice/)
  assert.deepEqual(json('worlds/twice/maps.json').maps[0], document.maps[0], 'left exactly as it was')
  assert.deepEqual(worlds.outlineUses('vale').map((u) => u.map), ['town', 'house'])
  assert.ok(worlds.mapRead('vale', 'town') && maps.read('town'))
  assert.equal(pendingConversions()[0].id, only.id, 'it can be tried again')
})
