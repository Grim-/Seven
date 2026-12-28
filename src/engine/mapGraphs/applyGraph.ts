import { givenAt, graphTakes, seedNumber, type GraphValue } from '@shared/graphTypes'
import type { AppliedChange, GraphApply } from '@shared/mapGen/graphApply'
import { BoundedGraphCache } from '@shared/mapGen/boundedCache'
import { transformedSource } from '@shared/mapGen/generatedSource'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapRef } from '@shared/mapGen/mapRef'
import { bakeTarget, NO_MADE_LAND, outlineCellsEdit } from '@shared/mapBake'
import { areaFrom0, areaShared } from '@shared/mapLayers/area'
import { withSpaceCleared } from '@shared/mapLayers/completeMap'
import { cellChangeOf } from '@shared/game/cellEdits'
import { bakeOutline } from '../maps/bakeHost'
import { readCellIds } from '../maps/chunkCells'
import type { ChunkedMapRead } from '../maps/chunkFiles'
import { engineBakeBatch } from '../maps/bakeBatch'
import { terrainSource } from '../maps/terrainSource'
import { MapUndoRecord } from '../maps/undoRecord'
import { engineWork } from '../util/work'
import { bakeStored, givenFrom, libraryGraph, placeStored, reportedSource, sameMap, storedTarget, type GraphRunOptions } from './run'
import { freezeReads } from '@shared/mapGen/freeze'
import { terrainTilesetFor } from '@shared/mapGen/writeMap'
import { ensureDefaultMapTileset } from '../maps/defaultTileset'

/** What a change kept by `record` did: the map as it is now (`now`), and the cells it took away and made since `before`. */
function changeOf(record: MapUndoRecord, now: ChunkedMapRead, before: ReadonlySet<string>): AppliedChange {
  return { undo: record.id, before: record.before, after: { map: now.outline, layers: now.layers }, cells: cellChangeOf(before, readCellIds(now)) }
}

/**
 * Applies a graph to a stored map a batch of chunks at a time, keeping what it replaces on disk so it can be taken back.
 * This is the one place that says where a graph's result goes. A graph that changes a map reads the complete map it
 * changes an area at a time. One that makes a map is that complete map's land from tile 0,0 on, in place of the land last
 * generated, the map growing to hold it (with `clear`, everything else in that complete map goes and it is the result's
 * size); it goes into a new complete map when the map has none, or is stamped at a tile. The complete map keeps its id,
 * and the map's other complete maps are left alone.
 */
export async function applyGraph(input: GraphApply & { inputs?: Record<string, GraphValue> }): Promise<AppliedChange> {
  const { target, graph, clear, at, transform, label, inputs } = input
  const into = input.into ?? target.inside
  const stored = storedTarget(target)
  const start = stored.read()
  // Asked for no tileset, it draws with the default one.
  const tileset = input.tileset ?? terrainTilesetFor(start.outline, ensureDefaultMapTileset())
  const before = readCellIds(start)
  const record = MapUndoRecord.start(start)
  const save = record.saving(stored.save, stored.read)
  const saving = { save, made: stored.made }
  const terrain = terrainSource()
  try {
    const takes = graphTakes(graph, mapNodeRegistry)
    if (takes) {
      // What it changes is read from the complete map an area at a time; a stamp reads only the area under it.
      // It is read as it was before the change: a batch reads past its own chunks, into ones already changed.
      const changes = givenFrom({ ...target, inside: into }, graph, record.asItWas(start))
      // A stamp changes what of it lies on made land; past that there is nothing to change.
      const made = areaFrom0(changes.width, changes.height)
      const under = at ? areaShared({ ...at, columns: graph.width, rows: graph.height }, made) : made
      if (!under) throw new Error(`${start.outline.name} ${NO_MADE_LAND}`)
      const { source, issues } = await reportedSource(
        { ...graph, width: under.columns, height: under.rows },
        {
          env: {
            seed: seedNumber(graph.seed),
            givenReader: givenAt(changes.given, under),
            ...(inputs ? { inputs } : {})
          },
          cache: new BoundedGraphCache(),
          gathered: new Map()
        },
        start.outline.id
      )
      if (!source) throw new Error(`${graph.name || label} gives no Map${issues.length ? ` (${issues.join('; ')})` : ''}.`)
      if (source.width !== under.columns || source.height !== under.rows) {
        throw new Error(`${graph.name || label} gave a ${source.width}×${source.height} map for ${under.columns}×${under.rows} of land.`)
      }
      await placeStored(stored.read(), { source, column: under.column, row: under.row, into: changes.into, tileset, terrain, changing: true }, saving)
      if (clear) {
        save(outlineCellsEdit(withSpaceCleared(bakeOutline(stored.read()), changes.into), {}))
      }
    } else {
      const made = await reportedSource(
        graph,
        {
          env: {
            seed: seedNumber(graph.seed),
            ...(inputs ? { inputs } : {})
          },
          cache: new BoundedGraphCache(),
          gathered: new Map()
        },
        start.outline.id
      )
      if (!made.source) throw new Error(`${graph.name || label} gives no Map${made.issues.length ? ` (${made.issues.join('; ')})` : ''}.`)
      const source = transform ? transformedSource(made.source, transform) : made.source
      const read = stored.read()
      const goes = bakeTarget(read.outline, into)
      const generator = freezeReads(graph, (ref) => sameMap(target, ref), read.outline.generator)
      if (at) {
        if (!goes) throw new Error(`${read.outline.name} has no map to stamp into.`)
        await placeStored(read, { source, ...at, into: goes.id, tileset, terrain, ...(input.ignoreWater ? { ignoreWater: true } : {}) }, saving)
      } else if (goes && !clear) {
        await placeStored(read, { source, column: 0, row: 0, into: goes.id, covers: true, tileset, terrain }, saving, generator)
      } else {
        await bakeStored(read, { generated: source, into: goes?.id, label, tileset, generator, terrain }, saving, (o) => (goes ? withSpaceCleared(o, goes.id) : o))
      }
    }
    return changeOf(record, stored.read(), before)
  } catch (err) {
    // Whatever was saved before it failed or was stopped is put back, so the map is never left half changed.
    await engineWork.run({ label: `Putting back ${start.outline.name}`, area: 'maps', unit: 'chunks', subject: start.outline.id, cancellable: false }, (work) => record.restore(stored.save, engineBakeBatch(), work))
    record.drop()
    throw err
  }
}

/**
 * Applies a graph from the graph library (built-in, saved, Module) to a stored map with no window open (storyboards,
 * logic boards, presets): made at the size asked for, else the land the map has. Nothing takes it back, so its record goes.
 */
export async function applyMapGraph(id: string, target: MapRef, opts?: GraphRunOptions): Promise<{ map: string; graph: string }> {
  const graph = libraryGraph(id, { ...opts, targetMap: target })
  const change = await applyGraph({ target, graph, label: graph.name, ...(opts?.inputs ? { inputs: opts.inputs } : {}) })
  dropChange(change.undo)
  return { map: change.after.map.name, graph: graph.name }
}

/** A record of a change made this run; throws when there is none. */
function recordOf(id: string): MapUndoRecord {
  const record = MapUndoRecord.find(id)
  if (!record) throw new Error('That change can no longer be taken back.')
  return record
}

/** Takes a change back, keeping a record of what it puts back so that can be taken back too (redo); the first record goes. */
export async function undoChange(target: MapRef, id: string): Promise<AppliedChange> {
  const record = recordOf(id)
  const stored = storedTarget(target)
  const start = stored.read()
  const before = readCellIds(start)
  const back = MapUndoRecord.start(start)
  await engineWork.run({ label: `Undoing on ${start.outline.name}`, area: 'maps', unit: 'chunks', subject: start.outline.id, cancellable: false }, (work) =>
    record.restore(back.saving(stored.save, stored.read), engineBakeBatch(), work)
  )
  record.drop()
  return changeOf(back, stored.read(), before)
}

/** Lets go of a change's record: it can no longer be taken back. */
export function dropChange(id: string): void {
  MapUndoRecord.find(id)?.drop()
}

/** Chunks of the map as it was before a change, of those the change replaced. */
export function changedChunks(id: string, want: Record<string, string[]>): Record<string, Record<string, unknown>> {
  return recordOf(id).parts(want)
}
