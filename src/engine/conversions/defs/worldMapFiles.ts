import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { mapRows } from '@shared/maps'
import { isVaultLocked } from '@shared/sealed'
import { writeChunks } from '../../maps/chunkFiles'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, writeJson } from '../../util/fs'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

type Document = Record<string, unknown> & { maps: unknown[] }

const KEY = /^[a-z0-9_-]+$/

/** The worlds whose map list still keeps maps inside it, with those maps' ids. */
function pending() {
  return worlds.list().flatMap(({ id }) => {
    const file = worlds.usesFile(id)
    const document = readJson<Document | null>(file, null)
    if (!document || !Array.isArray(document.maps)) return []
    const inline = mapRows(document).filter((row) => row.instance !== undefined).map((row) => String(row.map))
    return inline.length ? [{ id, file, document, inline }] : []
  })
}

/** Every file under a folder, as backup entries named from the data root. */
function filesUnder(dir: string, name: string): ArchiveFileInput[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).map((entry) => ({ name: name + '/' + entry, data: readBytes(path.join(dir, entry)) }))
}

registerConversion({
  id: 'world-map-files',
  domain: 'world-map-files',
  title: 'World maps in their own files',
  description:
    "Move each World map still kept inside the World's map list into its own file, a chunk per file, so it is read and written a chunk at a time like every other map. Placements, bindings, baselines and saves are kept.",
  inspect() {
    const items = pending()
    if (!items.length) return null
    return {
      affects: [
        ...items.map((item) => 'worlds/' + item.id + '/maps.json · ' + item.inline.length + ' map(s) · ' + item.inline.join(', ')),
        'Each map moves to worlds/<world>/maps/<map>.json with its chunks beside it. Nothing else is changed.'
      ]
    }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    for (const item of pending()) {
      files.push({ name: 'worlds/' + item.id + '/maps.json', data: readBytes(item.file) })
      for (const map of item.inline.filter((m) => KEY.test(m))) {
        const own = worlds.mapFile(item.id, map)
        const at = 'worlds/' + item.id + '/maps/'
        if (fs.existsSync(own)) files.push({ name: at + path.basename(own), data: readBytes(own) })
        const dir = worlds.mapChunkDir(item.id, map)
        for (const layer of fs.existsSync(dir) ? fs.readdirSync(dir) : []) files.push(...filesUnder(path.join(dir, layer), at + path.basename(dir) + '/' + layer))
      }
    }
    return files
  },
  apply() {
    let count = 0
    const issues: string[] = []
    for (const item of pending()) {
      const rows = mapRows(item.document)
      const next = item.document.maps.slice()
      const moved: string[] = []
      for (const [index, row] of rows.entries()) {
        if (row.instance === undefined) continue
        const map = String(row.map)
        try {
          if (!KEY.test(map) || rows.filter((r) => r.map === map).length !== 1) throw new Error('has a missing, invalid or duplicate map id.')
          // Kept inside the list, the map is stored whole: it is split, exactly as it is (later conversions bring it up to
          // date), into its own file and a file per chunk.
          const kept = writeChunks(row.instance, worlds.mapChunkDir(item.id, map))
          writeJson(worlds.mapFile(item.id, map), kept)
          if (!isDeepStrictEqual(readJson(worlds.mapFile(item.id, map), null), JSON.parse(JSON.stringify(kept)))) throw new Error('its own file could not be verified.')
          const { instance: _moved, ...rest } = row
          next[index] = rest
          moved.push(map)
        } catch (err) {
          if (isVaultLocked(err)) throw err
          issues.push(item.id + ' / ' + map + ' · ' + (err instanceof Error ? err.message : String(err)))
        }
      }
      if (!moved.length) continue
      if (!isDeepStrictEqual(readJson(item.file, null), item.document)) throw new Error('World maps changed during conversion for ' + item.id)
      const expected = { ...item.document, maps: next }
      try {
        writeJson(item.file, expected)
        if (!isDeepStrictEqual(readJson(item.file, null), expected)) throw new Error('Verification failed for ' + item.id)
      } catch (err) {
        writeJson(item.file, item.document)
        if (!isDeepStrictEqual(readJson(item.file, null), item.document)) {
          throw new Error('Could not restore the map list of ' + item.id + '. Check the conversion backup.')
        }
        throw err
      }
      count += moved.length
      worlds.emit('changed', item.id)
    }
    const summary = 'Moved and verified ' + count + ' World map(s) into their own files.'
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
