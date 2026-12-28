import fs from 'node:fs'
import path from 'node:path'
import { maps } from '../../maps/store'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { saves } from '../../worlds/saves'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'
import { convertMapCells } from '../trees/mapCells'

interface Plan {
  label: string
  file: string
  count: number
  unplaced: string[]
  changed: () => void
}

const jsonFiles = (dir: string): string[] => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => path.join(dir, n)) : [])

function plans(): Plan[] {
  const out: Plan[] = []
  const seen = new Set<string>()
  const add = (label: string, file: string, changed: () => void) => {
    if (seen.has(file) || !fs.existsSync(file)) return
    seen.add(file)
    const { count, unplaced } = convertMapCells(readJson<unknown>(file, null))
    if (count) out.push({ label, file, count, unplaced, changed })
  }
  for (const meta of maps.list()) add(`maps/${meta.id}.json`, path.join(dataRoot, 'maps', `${meta.id}.json`), () => maps.emit('changed', meta.id))
  for (const w of worlds.list()) {
    for (const file of jsonFiles(path.join(dataRoot, 'worlds', w.id))) add(`worlds/${w.id}/${path.basename(file)}`, file, () => worlds.emit('changed', w.id))
    for (const own of worlds.mapFiles(w.id)) add(`worlds/${w.id}/maps/${path.basename(own.file)}`, own.file, () => worlds.emit('changed', w.id))
  }
  for (const file of jsonFiles(path.join(dataRoot, 'saves'))) {
    add(`saves/${path.basename(file)}`, file, () => saves.emit('changed', String(readJson<{ world?: unknown }>(file, {}).world ?? '')))
  }
  return out
}

const unplacedNote = (p: Plan) => (p.unplaced.length ? `; cells not placed on ${p.unplaced.join(', ')}` : '')

registerConversion({
  id: 'map-cells-on-maps',
  domain: 'map-cells',
  title: 'Map cells belong to each map',
  description:
    "A map's cells now belong to the complete map they were made for, kept compactly in its chunks (each corner once), like its tiles and collision. A map with no complete map gets one holding everything it had. Cells that crossed a chunk line are cut along it; the largest piece keeps its id and every piece keeps its region. A map holding several complete maps, or one not at the map's top-left, can't have its old cells placed: it is listed, and Regenerate cells makes new ones. Run it before opening those maps and worlds: until then their cells do not load.",
  blocking: true,
  inspect() {
    const found = plans()
    return found.length ? { affects: found.map((p) => `${p.label} (${p.count})${unplacedNote(p)}`) } : null
  },
  collectBackup() {
    return plans().map((p) => ({ name: path.relative(dataRoot, p.file).replace(/\\/g, '/'), data: readBytes(p.file) }))
  },
  apply() {
    const found = plans()
    for (const p of found) {
      writeJson(p.file, convertMapCells(readJson<unknown>(p.file, null)).value)
      if (convertMapCells(readJson<unknown>(p.file, null)).count) throw new Error('Could not verify ' + p.label)
    }
    for (const p of found) p.changed()
    const unplaced = found.flatMap((p) => p.unplaced)
    const note = unplaced.length ? ` Regenerate cells on ${unplaced.join(', ')}: their old cells could not be placed.` : ''
    return { summary: `Put map cells on their maps in ${found.length} file${found.length === 1 ? '' : 's'}.${note}` }
  }
})
