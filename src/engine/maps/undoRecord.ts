import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { childLayers, type MapData, type MapLayer } from '@shared/maps'
import type { MapEdit } from '@shared/mapLayers'
import type { RecordedOutline } from '@shared/mapGen/graphApply'
import type { WorkHandle } from '@shared/work/types'
import { dataRoot } from '../util/paths'
import { newId, readJson, removePath } from '../util/fs'
import { checkedCells, chunkFile, givenParts, writeChunkFile, type ChunkedMapRead } from './chunkFiles'

/** Where the records of the changes made this run are kept: cleared once each run, as nothing can undo them after. */
const RECORDS = path.join(dataRoot, 'cache', 'map-undo')
const ID = /^undo_[a-z0-9]+$/
/** The records started this run, by id. */
const records = new Map<string, MapUndoRecord>()
const PREFIX = 'undo'

/** What a record keeps of each chunk it saw before it changed: its part then, or null when it had none. */
interface KeptPart {
  was: unknown
}

/** Saves one edit of a stored map (a blueprint, or a world's map), giving its outline as saved. */
export type SaveEdit = (edit: MapEdit) => MapData

let cleared = false

/** The records folder, emptied the first time it is used in a run. */
function recordsDir(): string {
  if (!cleared) {
    removePath(RECORDS)
    cleared = true
  }
  return RECORDS
}

/**
 * What a change to a stored map replaced, kept on disk a chunk at a time as the change is saved (`saving`), so the
 * change can be taken back (`restore`) without the map ever being held whole: before each edit is saved, every chunk
 * it changes, and every chunk of a layer it drops, is copied as it was (once); the outline and cells as they were are
 * kept when it starts.
 */
export class MapUndoRecord {
  private readonly kept = new Map<string, Set<string>>()

  private constructor(
    readonly id: string,
    private readonly dir: string,
    readonly before: RecordedOutline
  ) {}

  /** Starts a record of a change to the map `read` reads, as it is now. */
  static start(read: ChunkedMapRead): MapUndoRecord {
    const id = newId(PREFIX)
    const dir = path.join(recordsDir(), id)
    const before: RecordedOutline = { map: read.outline, layers: read.layers }
    const record = new MapUndoRecord(id, dir, before)
    records.set(id, record)
    return record
  }

  /** A record started this run, by id; null when there is none (dropped, or from an earlier run). */
  static find(id: string): MapUndoRecord | null {
    if (!ID.test(id)) throw new Error(`"${id}" is not a change record.`)
    return records.get(id) ?? null
  }

  private keep(layer: string, key: string, was: unknown): void {
    const keys = this.kept.get(layer) ?? this.kept.set(layer, new Set()).get(layer)!
    if (keys.has(key)) return
    writeChunkFile(this.dir, layer, key, { was: was ?? null } satisfies KeptPart)
    keys.add(key)
  }

  private holds(layer: string, key: string): boolean {
    return this.kept.get(layer)?.has(key) === true
  }

  /** `save` keeping, before each edit is saved, what it replaces as `now()` (the map as stored then) reads it. */
  saving(save: SaveEdit, now: () => ChunkedMapRead): SaveEdit {
    return (edit) => {
      const read = now()
      const staying = new Set<string>()
      const walk = (layers: readonly MapLayer[]) => {
        for (const l of layers) {
          staying.add(l.id)
          walk(childLayers(l) ?? [])
        }
      }
      walk(edit.map.layers)
      for (const [layer, parts] of Object.entries(givenParts(edit.map, checkedCells(edit.cells), edit.parts))) {
        for (const [key, part] of Object.entries(parts)) {
          if (this.holds(layer, key)) continue
          const was = read.part(layer, key)
          if (!isDeepStrictEqual(was ?? null, part ?? null)) this.keep(layer, key, was)
        }
      }
      // A layer the edit drops loses every chunk it has.
      for (const [layer, info] of Object.entries(read.layers)) {
        if (staying.has(layer)) continue
        for (const key of info.chunks) if (!this.holds(layer, key)) this.keep(layer, key, read.part(layer, key))
      }
      return save(edit)
    }
  }

  /** The chunks changed since the record started, by layer. */
  changed(): Record<string, string[]> {
    return Object.fromEntries([...this.kept].map(([layer, keys]) => [layer, [...keys]]))
  }

  /** The map as it was when the record started, however much of it has been changed since: `start` is how it was read then. */
  asItWas(start: ChunkedMapRead): ChunkedMapRead {
    return {
      ...start,
      part: (layer, key) => (this.holds(layer, key) ? (this.parts({ [layer]: [key] })[layer][key] ?? undefined) : start.part(layer, key))
    }
  }

  /** The chunks of the map as it was, of those this record kept (per layer, by key; null for one it had none of; one it did not keep is left out). */
  parts(want: Record<string, string[]>): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {}
    for (const [layer, keys] of Object.entries(want)) {
      const parts: Record<string, unknown> = {}
      for (const key of keys) {
        if (!this.holds(layer, key)) continue
        parts[key] = readJson<KeptPart | null>(chunkFile(this.dir, layer, key), null)?.was ?? null
      }
      out[layer] = parts
    }
    return out
  }

  /**
   * Puts the map back as it was, a batch of chunks at a time, each saved with `save` (which may itself keep a record,
   * for redo); returns the outline as saved. Layers the map did not have then go; chunks it did not have go.
   */
  async restore(save: SaveEdit, batch: number, work: WorkHandle): Promise<MapData> {
    const { map, layers } = this.before
    const cells: Record<string, unknown> = {}
    for (const [id, info] of Object.entries(layers)) if (info.cells !== undefined) cells[id] = info.cells
    const pending: [string, string][] = []
    for (const [layer, keys] of this.kept) if (layers[layer]) for (const key of keys) pending.push([layer, key])
    work.total(Math.max(1, pending.length))
    let saved = save({ map, cells, parts: {} })
    for (let i = 0; i < pending.length; i += batch) {
      const parts: Record<string, Record<string, unknown>> = {}
      for (const [layer, key] of pending.slice(i, i + batch)) {
        const kept = readJson<KeptPart | null>(chunkFile(this.dir, layer, key), null)
        ;(parts[layer] ??= {})[key] = kept?.was ?? null
      }
      saved = save({ map, cells, parts })
      work.step(Math.min(batch, pending.length - i))
    }
    return saved
  }

  /** Lets go of the record: what it kept is deleted. */
  drop(): void {
    records.delete(this.id)
    removePath(this.dir)
  }
}
