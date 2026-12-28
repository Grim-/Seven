import { savingParts } from './savingParts'
import { useMemo, useRef } from 'react'
import { ChunksNotHeld, type ChunkSkip, type ChunkVersions,type HeldMap, type MapEdit, type SpaceArea } from '@shared/mapLayers'
import { areaUnder } from '@shared/mapLayers/area'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { spaceArea, type MapData, type MapSpace, type WorldMapUse } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { useDraft, type SaveStatus } from '../ui/autosave'
import { failed } from '../../lib/notify'

/** Where an edited value keeps its map. */
export interface MapLens<T> {
  map(value: T): MapData
  withMap(value: T, map: MapData): T
}

/** A map edited on its own. */
export const MAP_LENS: MapLens<MapData> = { map: (m) => m, withMap: (_m, map) => map }

/** One of a world's maps, edited with how the world uses it. */
export const MAP_USE_LENS: MapLens<WorldMapUse> = { map: (u) => u.instance, withMap: (u, instance) => ({ ...u, instance }) }

export interface HeldDraft<T> {
  /**
   * The value with its map whole as held when it was last edited or saved (chunks read since are not in it: `latest` has
   * them, and `LiveMapLayers` draws them).
   */
  draft: T
  /**
   * Changes the draft (each edit changes only the chunks it touched) and saves it after a pause. A value is taken as made
   * from `from` (by default the latest value), a function as made from the latest value: only what differs from that changes.
   */
  change: (next: T | ((current: T) => T), from?: T) => void
  /** The latest value with its map whole as held now, for work that finishes between renders. */
  latest: () => T
  /** Saves `next` (made from `from`, by default the latest value) now, with `save`, and takes what it saved as the draft. */
  saveNow: (next: T, save: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>, from?: T) => Promise<void>
  /** Keeps these map tile areas (but what `skip` leaves out) held (under `name`, until `release`), loading what isn't, and gives the latest value with them in. */
  hold: (areas: readonly SpaceArea[], name?: string, skip?: ChunkSkip) => Promise<T>
  release: (name?: string) => void
  reset: (value: T) => void
  flush: () => Promise<void>
  status: SaveStatus
  error: string | null
}

/** A space with parts of it loaded, which stay loaded until `release`. */
export interface HeldSpace {
  map: MapSpace
  release(): void
}

/** Loads some areas of a space for work that takes a while, and gives the space with them in. */
export async function holdSpaceAreas<T>(draft: Pick<HeldDraft<T>, 'hold' | 'release'>, lens: MapLens<T>, space: string, areas: readonly SpaceArea[]): Promise<HeldSpace> {
  const name = `held-space-area-${crypto.randomUUID()}`
  const release = () => draft.release(name)
  try {
    return { map: mapSpace(lens.map(await draft.hold(areas, name)), space), release }
  } catch (err) {
    release()
    throw err
  }
}

/** `holdSpaceAreas` for what lies under `area` (the space's pixels; all of it when null). */
export const holdSpaceArea = <T>(draft: Pick<HeldDraft<T>, 'hold' | 'release'>, lens: MapLens<T>, space: MapSpace, area: Bounds | null): Promise<HeldSpace> =>
  holdSpaceAreas(draft, lens, space.space, [{ space: space.space, ...(area ? areaUnder(area, space.tile) : spaceArea(space)) }])

const PIN = 'held-draft-edit'
const PIN_AREA = 'held-draft-area'

/**
 * An editor's draft of a map held a chunk at a time (`held`): `source` and every saved value keep only the map's outline;
 * the draft shows it whole as held; an edit changes only the chunks it touched and `save` writes only those. An edit
 * that reaches chunks that aren't held loads them and is made again.
 */
export function useHeldDraft<T>(source: T, held: HeldMap, lens: MapLens<T>, save: (value: T, edit: MapEdit) => Promise<{ versions: ChunkVersions }>): HeldDraft<T> {
  const base = useDraft(source, async (value) => {
    const edit = held.takeEdit(lens.map(value))
    // A failed save is routed by its work (the draft shows it too).
    const { versions } = await savingParts(edit.map, edit, () => save(value, edit), false)
    held.saved(edit, versions)
  })
  // Made again when the map is edited or saved, not as chunks are read and let go (what draws the map reads those as they
  // come: `LiveMapLayers`, and `latest` for work done between renders), so reading chunks never draws the whole editor again.
  const draft = useMemo(() => lens.withMap(base.draft, held.joined(lens.map(base.draft))), [base.draft, held, lens])
  // The latest value (its map's outline), for changes made between renders.
  const outlineValue = useRef(base.draft)
  outlineValue.current = base.draft

  /** The latest value with its map whole as held now. */
  const latest = (): T => lens.withMap(outlineValue.current, held.joined(lens.map(outlineValue.current)))

  /** `next` (made from the whole map `from`) with only its map's outline kept; its chunks are now held as edited. */
  const outlined = (from: MapData, next: T): T => lens.withMap(next, held.edit(from, lens.map(next)))

  const take = (value: T) => {
    outlineValue.current = value
    base.change(value)
  }

  const change = (next: T | ((current: T) => T), from?: T, retried = false) => {
    try {
      if (typeof next !== 'function') {
        take(outlined(lens.map(from ?? latest()), next))
        return
      }
      const whole = latest()
      take(outlined(lens.map(from ?? whole), (next as (current: T) => T)(whole)))
    } catch (err) {
      if (!(err instanceof ChunksNotHeld)) throw err
      // What the edit needs is loaded; an edit made from the draft as it is then is made again (once), one made from an older map can't be.
      const retry = typeof next === 'function' && from === undefined && !retried
      held
        .pin(PIN, err.areas)
        .then(() => {
          if (retry) change(next, undefined, true)
          else failed('Could not change the map')(err)
        })
        .catch(failed('Could not load the parts of the map this change needs'))
        .finally(() => held.unpin(PIN))
    }
  }

  // Nothing is changed here until it is saved: a save that fails leaves the draft as it was.
  const saveNow = async (next: T, write: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>, from: T = latest()) => {
    await base.flush()
    const plan = held.plan(lens.map(from), lens.map(next))
    const { value: saved, versions } = await savingParts(plan.outline, plan.edit, () => write(lens.withMap(next, plan.outline), plan.edit), true)
    plan.apply()
    held.saved(plan.edit, versions)
    outlineValue.current = saved
    base.reset(saved)
  }

  const hold = async (areas: readonly SpaceArea[], name = PIN_AREA, skip?: ChunkSkip): Promise<T> => {
    await held.pin(name, areas, skip)
    return latest()
  }

  const reset = (value: T) => {
    outlineValue.current = value
    base.reset(value)
  }

  return { draft, latest, change, saveNow, hold, release: (name = PIN_AREA) => held.unpin(name), reset, flush: base.flush, status: base.status, error: base.error }
}
