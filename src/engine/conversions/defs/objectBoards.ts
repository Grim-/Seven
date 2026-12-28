import fs from 'node:fs'
import path from 'node:path'
import { maps } from '../../maps/store'
import { mapObjectsStore } from '../../mapObjects/store'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'
import { convertObjectLayers, convertStoredObjects } from '../trees/objectBoards'
import type { Converted } from '../trees/pieceLists'

interface Plan {
  label: string
  file: string
  count: number
  convert: (raw: unknown) => Converted
  changed: () => void
}

function plans(): Plan[] {
  const out: Plan[] = []
  const add = (label: string, file: string, convert: (raw: unknown) => Converted, changed: () => void) => {
    if (!fs.existsSync(file)) return
    const r = convert(readJson<unknown>(file, null))
    if (r.count) out.push({ label, file, count: r.count, convert, changed })
  }
  add('mapObjects.json', path.join(dataRoot, 'mapObjects.json'), convertStoredObjects, () => mapObjectsStore.emit('changed'))
  for (const meta of maps.list()) add(`maps/${meta.id}.json`, path.join(dataRoot, 'maps', `${meta.id}.json`), convertObjectLayers, () => maps.emit('changed', meta.id))
  for (const w of worlds.list()) {
    add(`worlds/${w.id}/maps.json`, path.join(dataRoot, 'worlds', w.id, 'maps.json'), convertObjectLayers, () => worlds.emit('changed', w.id))
    for (const own of worlds.mapFiles(w.id)) add(`worlds/${w.id}/maps/${path.basename(own.file)}`, own.file, convertObjectLayers, () => worlds.emit('changed', w.id))
  }
  return out
}

registerConversion({
  id: 'object-boards-v1',
  domain: 'object-boards',
  title: 'Object storyboards become Run Board pieces',
  description:
    'A map object’s storyboard (a saved one with its inputs, or one stored with the object) moves into a Run Board piece on the object, so using it runs like any other piece. Links from objects to pages are dropped: they only opened an Inspect panel. Run it before using those objects: until then their storyboards do not run.',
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
    return { summary: `Moved object storyboards into Run Board pieces in ${found.length} file${found.length === 1 ? '' : 's'}.` }
  }
})
