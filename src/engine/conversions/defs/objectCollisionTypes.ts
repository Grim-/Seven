import fs from 'node:fs'
import path from 'node:path'
import { gameDefs } from '../../../modules/game/store'
import { maps } from '../../maps/store'
import { mapObjectsStore } from '../../mapObjects/store'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { saves } from '../../worlds/saves'
import { storyboards } from '../../worlds/storyboards'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'
import { convertCollisionTypes, convertStoredObjectCollisions } from '../trees/collisionTypes'
import type { Converted } from '../trees/pieceLists'

interface Plan {
  label: string
  file: string
  count: number
  convert: (raw: unknown) => Converted
  changed: () => void
}

const jsonFiles = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => path.join(dir, n)) : [])

function plans(): Plan[] {
  const out: Plan[] = []
  const seen = new Set<string>()
  const add = (label: string, file: string, convert: (raw: unknown) => Converted, changed: () => void) => {
    if (seen.has(file) || !fs.existsSync(file)) return
    seen.add(file)
    const r = convert(readJson<unknown>(file, null))
    if (r.count) out.push({ label, file, count: r.count, convert, changed })
  }
  add('mapObjects.json', path.join(dataRoot, 'mapObjects.json'), convertStoredObjectCollisions, () => mapObjectsStore.emit('changed'))
  for (const meta of maps.list()) add(`maps/${meta.id}.json`, path.join(dataRoot, 'maps', `${meta.id}.json`), convertCollisionTypes, () => maps.emit('changed', meta.id))
  for (const w of worlds.list()) {
    for (const file of jsonFiles(path.join(dataRoot, 'worlds', w.id))) add(`worlds/${w.id}/${path.basename(file)}`, file, convertCollisionTypes, () => worlds.emit('changed', w.id))
    for (const own of worlds.mapFiles(w.id)) add(`worlds/${w.id}/maps/${path.basename(own.file)}`, own.file, convertCollisionTypes, () => worlds.emit('changed', w.id))
  }
  for (const world of ['', ...worlds.list().map((w) => w.id)]) {
    for (const file of jsonFiles(path.dirname(storyboards.fileFor(world, 'board')))) add(`storyboards/${world || 'global'}/${path.basename(file)}`, file, convertCollisionTypes, () => storyboards.emit('changed', world))
  }
  for (const file of jsonFiles(path.join(dataRoot, 'moduledata', 'game'))) add(`game/${path.basename(file)}`, file, convertCollisionTypes, () => gameDefs.emit('changed'))
  for (const file of jsonFiles(path.join(dataRoot, 'saves'))) {
    add(`saves/${path.basename(file)}`, file, convertCollisionTypes, () => saves.emit('changed', String(readJson<{ world?: unknown }>(file, {}).world ?? '')))
  }
  return out
}

registerConversion({
  id: 'object-collision-types-v1',
  domain: 'object-collision-types',
  title: 'Object collision names a collision type',
  description:
    'Map objects, their states, place entrances, Toggle Map Layer storyboard nodes and saved map layer changes now name a collision type instead of solid, passable, water or bridge. Solid and water become Only when allowed, bridge becomes Passable, passable becomes none (the ground decides); an unwalkable entrance or solid layer change becomes Only when allowed. Run it before opening those worlds and saves: until then they do not load.',
  blocking: true,
  inspect() {
    const found = plans()
    return found.length ? { affects: found.map((p) => `${p.label} (${p.count})`) } : null
  },
  collectBackup() {
    return plans().map((p) => ({ name: path.relative(dataRoot, p.file).replace(/\\/g, '/'), data: readBytes(p.file) }))
  },
  apply() {
    const found = plans()
    for (const p of found) {
      writeJson(p.file, p.convert(readJson<unknown>(p.file, null)).value)
      if (p.convert(readJson<unknown>(p.file, null)).count) throw new Error('Could not verify ' + p.label)
    }
    for (const p of found) p.changed()
    return { summary: `Named collision types in ${found.length} file${found.length === 1 ? '' : 's'}.` }
  }
})
