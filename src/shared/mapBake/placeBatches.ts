import { TILE_READ_REACH } from 'agent_map_gen'
import type { GeneratedPart, GeneratedSource } from '../mapGen/generatedSource'
import { changeLayer, type MapData } from '../maps'
import { areaAround, areaShared, checkArea, sameArea } from '../mapLayers/area'
import { chunkKeysOver, chunkPart } from '../mapLayers/chunk'
import type { TileArea } from '../mapLayers/collision'
import { completeMapOf } from '../mapLayers/completeMap'
import { keptPast } from '../mapLayers/tilesKept'
import type { WorkHandle } from '../work'
import { inBatches } from './batch'
import { CoverKeeper } from './coverKeeper'
import { draftEdit, heldDraft, layerTree } from './draft'
import { generatedParts } from './generatedParts'
import { outlineCellsEdit, withCellHeaders } from './heldHost'
import { madeLand, NO_LAND } from './change'
import { placeGenerated, withCellsRemade, type PlaceInput } from './place'
import { bakeTarget } from './registry'
import type { BakeHost } from './runner'
import { trimmedHost } from './trimmedHost'

/** What placing a generator's result into a map a batch of chunks at a time is given. */
export interface PlaceSourceInput extends Omit<PlaceInput, 'map' | 'generated' | 'origin' | 'drawn' | 'held'> {
  /** The result, read a batch at a time. Its top-left cell goes on tile (`column`, `row`) of the complete map. */
  source: GeneratedSource
  /**
   * The result is the complete map's land, from tile 0,0 on, in place of the land last generated: what that had past the
   * result goes, and the complete map keeps what the result made and its landmarks. Left out, it goes in where it lies.
   */
  covers?: boolean
}

/** The area a complete map has once a result lying over `lies` is its land: the result's, when it held nothing past the land before, else grown to hold it. */
function areaWithLand(area: TileArea, land: TileArea | null, lies: TileArea): TileArea {
  return land && sameArea(areaAround(area, land), land) ? lies : areaAround(area, lies)
}

/**
 * Places a generator's result into a complete map of a map read a chunk at a time (`host`), the complete map growing to
 * hold it: each batch of `batch` chunks the result covers is held with the layers inside that complete map, gets the
 * result there (read over those chunks and as far past as its tiles' blends reach), is saved and let go, so memory stays
 * one batch whatever the map's size (`placeGenerated` says what goes in). With `covers`, the chunks only the old land
 * reached lose it first; what lies outside both is never read. A `changing` result goes in where the map has land.
 * Steps `work` by chunks and stops between batches once its signal aborts. Returns the outline as saved.
 */
export async function placeInBatches(start: MapData, input: PlaceSourceInput, stored: BakeHost, batch: number, work: WorkHandle | null): Promise<MapData> {
  const { source, covers, ...rest } = input
  const { column, row } = covers ? { column: 0, row: 0 } : input
  const was = bakeTarget(start, input.into)
  if (!was) throw new Error(`${start.name} has no map to place into.`)
  const land = madeLand(was)
  const whole = { column, row, columns: source.width, rows: source.height }
  const lies = input.changing ? areaShared(whole, was.area) : whole
  if (!lies) throw new Error(`${was.name} ${NO_LAND}`)
  const area = input.changing ? was.area : covers ? areaWithLand(was.area, land, lies) : areaAround(was.area, lies)
  checkArea(area, was.name)
  const sized = { ...start, layers: changeLayer(start.layers, was.id, () => ({ ...was, area })) }
  const keep = covers && land ? keptPast(land, lies) : null
  const host = keep ? trimmedHost(stored, start, keep) : stored
  const keeper = covers ? new CoverKeeper({ map: sized, generated: source, into: was.id, label: was.name, terrain: input.terrain }, was.id) : null
  const outline = keeper?.outline ?? sized
  const target = completeMapOf(outline, was.id)
  const ids = new Set(layerTree(target))
  const keys = chunkKeysOver(lies)
  const covered = new Set(keys)
  const cut = new Set(keep && land ? chunkKeysOver(land).filter((key) => !keep.whole(key)) : [])
  const beyond = [...cut].filter((key) => !covered.has(key))
  work?.total(beyond.length + keys.length)
  // Yield a macrotask so engine work-start IPC flushes to the renderer before heavy synchronous chunk work starts.
  const yieldTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  if (work) await yieldTick()
  let now = outline
  for (const keysNow of inBatches(beyond, batch)) {
    if (work?.signal.aborted) break
    await host.hold?.(target.id, keysNow)
    try {
      const edit = draftEdit(await withCellsRemade(heldDraft(now, ids, keysNow, host), target.id, input.terrain, keysNow), ids, keysNow)
      await host.save(edit)
      now = withCellHeaders(edit.map, edit.cells)
    } finally {
      host.release?.()
    }
    work?.step(keysNow.length)
    if (work) await yieldTick()
  }
  for (const keysNow of inBatches(keys, batch)) {
    if (work?.signal.aborted) break
    await host.hold?.(target.id, keysNow)
    try {
      const areas = new Map(keysNow.flatMap((key) => {
        const area = chunkPart(target.area, key)
        return area ? [[key, area] as const] : []
      }))
      const parts = await generatedParts(source, areas, TILE_READ_REACH, { column, row })
      let draft = heldDraft(now, ids, keysNow, host)
      for (const [span, part] of rowSpans(areas, parts)) {
        const drawn = areaShared(span, lies)
        if (!drawn) continue
        const at = { column: column + part.column, row: row + part.row }
        draft = await placeGenerated({
          ...rest,
          map: draft,
          generated: part.result,
          origin: part,
          drawn: { ...drawn, column: drawn.column - at.column, row: drawn.row - at.row },
          ...at,
          into: target.id,
          held: keysNow,
          // One row of the batch's chunks at a time: the ones the old land was cut out of.
          cut: keysNow.filter((key) => cut.has(key) && areas.get(key)?.row === span.row)
        })
      }
      const edit = draftEdit(draft, ids, keysNow)
      await host.save(keeper?.keep(edit, keysNow, parts) ?? edit)
      now = withCellHeaders(edit.map, edit.cells)
    } finally {
      host.release?.()
    }
    work?.step(keysNow.length)
    if (work) await yieldTick()
  }
  // Stopped part way, what the result made is not whole, so the map keeps none of it.
  if (keeper) {
    if (!work?.signal.aborted) now = keeper.finish()
    await host.save(outlineCellsEdit(now, {}))
  }
  return now
}

/** Each row of a batch's chunks as one area, with the result's part over it. */
function rowSpans(areas: ReadonlyMap<string, TileArea>, parts: ReadonlyMap<string, GeneratedPart>) {
  const spans = new Map<number, { area: TileArea; part: GeneratedPart }>()
  for (const [key, area] of areas) {
    const part = parts.get(key)
    if (!part) continue
    const had = spans.get(area.row)
    spans.set(area.row, { part, area: had ? { ...had.area, column: Math.min(had.area.column, area.column), columns: Math.max(had.area.column + had.area.columns, area.column + area.columns) - Math.min(had.area.column, area.column) } : area })
  }
  return [...spans.values()].map(({ area, part }) => [area, part] as const)
}
