import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { cleanMapUses, mapRows } from '@shared/maps'
import { isVaultLocked } from '@shared/sealed'
import { maps, validateMapContent } from '../../maps/store'
import type { ArchiveFileInput } from '../../portability/archive'
import { readBytes, readJson, removePath, writeJson } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { templateHashes } from '../../worlds/mapTemplate'
import { removeChunks } from '../../maps/chunkFiles'
import { worlds } from '../../worlds/store'
import { registerConversion } from '../registry'

type Document = Record<string, unknown> & { maps: unknown[] }
interface Source {
  index: number
  id: string
  file: string
}

function pendingWorlds() {
  return worlds.list().flatMap(({ id }) => {
    const file = path.join(worlds.folder(id), 'maps.json')
    const document = readJson<Document | null>(file, null)
    if (!document || !Array.isArray(document.maps)) return []
    const rows = mapRows(document)
    const sources: Source[] = []
    const issues: string[] = []
    for (const [index, row] of rows.entries()) {
      // Never overwrite an existing snapshot, even one that cannot be opened.
      if (Object.hasOwn(row, 'instance')) continue
      const key = row.map
      // The world's copy is kept in its own file: it has its content.
      if (typeof key === 'string' && /^[a-z0-9_-]+$/.test(key) && worlds.keepsMapFile(id, key)) continue
      const label = id + ' / ' + String(key ?? '#' + (index + 1))
      if (typeof key !== 'string' || !/^[a-z0-9_-]+$/.test(key) || rows.filter(r => r.map === key).length !== 1) {
        issues.push(label + ' has a missing, invalid or duplicate attachment ID.')
        continue
      }
      if (Object.hasOwn(row, 'templateHashes')) {
        issues.push(label + ' has a recorded baseline but no World content. A replacement could lose local edits.')
        continue
      }
      const source = path.join(dataRoot, 'maps', key + '.json')
      if (!fs.existsSync(source)) {
        issues.push(label + ' has no World content and its source map is missing.')
        continue
      }
      sources.push({ index, id: key, file: source })
    }
    return sources.length || issues.length ? [{ id, file, document, sources, issues }] : []
  })
}

/**
 * A world's own copy of its source map: written into the map's own file a chunk per file, read from the source a chunk
 * at a time; the row gets the baseline it was copied from.
 */
function ownedRow(world: string, row: Record<string, unknown>, source: Source) {
  const read = maps.read(source.id)
  if (!read || read.outline.id !== source.id) throw new Error('Missing or mismatched source map ' + source.id)
  validateMapContent(read.outline)
  const result = { ...row, template: source.id, templateHashes: templateHashes(read) }
  cleanMapUses({ maps: [{ ...result, instance: read.outline }] })
  worlds.putMapFile(world, source.id, read)
  return result
}

registerConversion({
  id: 'world-map-ownership',
  domain: 'world-map-ownership',
  title: 'World map ownership',
  description: 'Save independent World copies of maps stored by ID, each in its own file a chunk per file. Keep the original blueprint link for explicit updates and resets.',
  inspect() {
    const pending = pendingWorlds()
    if (!pending.length) return null
    return {
      affects: [
        ...pending.flatMap(item => [
          ...(item.sources.length ? ['worlds/' + item.id + '/maps.json · ' + item.sources.length + ' map(s) · ' +
            item.sources.map(source => source.id).join(', ')] : []),
          ...item.issues
        ]),
        'Existing World copies, placements, bindings and saves are preserved. No files are removed; each copy is written to worlds/<world>/maps/<map>.json with its chunks.'
      ]
    }
  },
  collectBackup() {
    const files: ArchiveFileInput[] = []
    for (const item of pendingWorlds()) {
      if (!item.sources.length) continue
      files.push({ name: 'worlds/' + item.id + '/maps.json', data: readBytes(item.file) })
      for (const source of item.sources) {
        files.push({ name: 'maps/' + source.id + '.json', data: readBytes(source.file) })
      }
    }
    return files
  },
  apply() {
    let count = 0
    const issues: string[] = []
    for (const item of pendingWorlds()) {
      issues.push(...item.issues)
      const rows = mapRows(item.document)
      const next = item.document.maps.slice()
      const copied: Source[] = []
      for (const source of item.sources) {
        try {
          next[source.index] = ownedRow(item.id, rows[source.index], source)
          copied.push(source)
        } catch (err) {
          if (isVaultLocked(err)) throw err
          issues.push(item.id + ' / ' + source.id + ' · ' + (err instanceof Error ? err.message : String(err)))
        }
      }
      if (!copied.length) continue
      const expected = { ...item.document, maps: next }
      if (!isDeepStrictEqual(readJson(item.file, null), item.document)) {
        throw new Error('World maps changed during conversion for ' + item.id)
      }
      try {
        writeJson(item.file, expected)
        const stored = readJson<Document | null>(item.file, null)
        if (!stored || !isDeepStrictEqual(stored, expected)) throw new Error('Verification failed for ' + item.id)
        for (const source of copied) if (!worlds.mapOutline(item.id, source.id, false)) throw new Error('Verification failed for ' + item.id + ' / ' + source.id)
      } catch (err) {
        writeJson(item.file, item.document)
        // The copies written for a list put back are taken away again, so the conversion still finds them to make.
        for (const source of copied) {
          removeChunks(worlds.mapChunkDir(item.id, source.id))
          removePath(worlds.mapFile(item.id, source.id))
        }
        if (!isDeepStrictEqual(readJson(item.file, null), item.document)) {
          throw new Error('Could not restore original maps for ' + item.id + '. Check the conversion backup.')
        }
        throw err
      }
      count += copied.length
      worlds.emit('changed', item.id)
    }
    const summary = 'Saved and verified ' + count + ' independent World map(s).'
    if (issues.length) throw new Error([summary, ...issues].join('\n'))
    return { summary }
  }
})
