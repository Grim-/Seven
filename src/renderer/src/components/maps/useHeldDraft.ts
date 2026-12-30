import { savingParts } from './savingParts'
import { useCallback, useMemo, useRef } from 'react'
import { ChunksNotHeld, editedOutline, type ChunkSkip, type ChunkVersions, type HeldMap, type MapEdit, type SpaceArea } from '@shared/mapLayers'
import { areaUnder, sameArea } from '@shared/mapLayers/area'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { spaceArea, type MapData, type MapSpace, type WorldMapUse } from '@shared/maps'
import type { Bounds } from '@shared/shapes'
import { sameTree } from '@shared/sameValue'
import { failed } from '../../lib/notify'
import { useSavedDraft, useSaveUnasked, type SavedDraft } from './useSavedDraft'

/** True when two map outlines have the exact same spaces and outer tile areas (no space grew or was added/removed). */
function sameSpaceBounds(a: MapData, b: MapData): boolean {
  const sa = mapSpaces(a)
  const sb = mapSpaces(b)
  if (sa.length !== sb.length) return false
  for (let i = 0; i < sa.length; i++) {
    if (sa[i].id !== sb[i].id || !sameArea(sa[i].area, sb[i].area)) return false
  }
  return true
}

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
   * The value with its map whole as held when the editor was last drawn for an edit or a save (chunks read since, and
   * tiles painted since, are not in it: `latest` has them, and what draws the map reads them where they are held).
   */
  draft: T
  /**
   * Changes the draft (each edit changes only the chunks it touched); `flush` saves it. A value is taken as made
   * from `from` (by default `draft`), a function as made from the latest value: only what differs from that changes.
   */
  change: (next: T | ((current: T) => T), from?: T) => void
  /**
   * Stages a live stroke frame directly into `HeldMap` chunks (updating `TileLayer` and `<LiveMapLayers>` immediately)
   * without triggering a full-workbench React `draft` re-render unless a map space grew its outer bounds.
   */
  stage: (next: (current: T) => T) => void
  /**
   * Ends a stroke: its staged frames (and an optional finalizer, such as `paintMade`) are part of the value, not saved
   * until `flush`. The editor is drawn again only when something other than what the map's chunks hold changed.
   */
  commitStaged: (finalize?: (current: T) => T) => void
  /** Calls `changed` after each finished change (not each frame of a stroke); returns how to stop. */
  listenEdits: (changed: () => void) => () => void
  /** The latest value with its map whole as held now, for work that finishes between renders. */
  latest: () => T
  /** Saves `next` (value made from `from`, by default `draft`, or updater of the latest value) now, with `save`, auto-loading missing chunks on `ChunksNotHeld`. */
  saveNow: (next: T | ((current: T) => T), save: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>, from?: T) => Promise<void>
  /** Keeps these map tile areas (but what `skip` leaves out) held (under `name`, until `release`), loading what isn't, and gives the latest value with them in. */
  hold: (areas: readonly SpaceArea[], name?: string, skip?: ChunkSkip) => Promise<T>
  release: (name?: string) => void
  reset: (value: T) => void
  /** Saves every edit not saved yet. */
  flush: () => Promise<void>
  /** Lets go of every edit not saved yet, for an editor about to close. */
  discard: () => void
  saving: SavedDraft<T>['saving']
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
 * that reaches chunks that aren't held loads them and is made again. Edits wait in the draft: they are saved when asked
 * (`flush`, `saveNow`; leaving the editor asks, `useUnsavedMap`), never for each edit.
 */
export function useHeldDraft<T>(source: T, held: HeldMap, lens: MapLens<T>, save: (value: T, edit: MapEdit) => Promise<{ versions: ChunkVersions }>): HeldDraft<T> {
  const base = useSavedDraft(source, async (value) => {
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
  const lastBaseDraft = useRef(base.draft)
  const stagedRef = useRef(false)
  if (lastBaseDraft.current !== base.draft) {
    lastBaseDraft.current = base.draft
    if (!stagedRef.current) outlineValue.current = base.draft
  }

  /** The latest value with its map whole as held now. */
  const latest = (): T => lens.withMap(outlineValue.current, held.joined(lens.map(outlineValue.current)))

  /** `next` (made from the whole map `from`) with only its map's outline kept; its chunks are now held as edited. */
  const outlined = (from: MapData, next: T): T => lens.withMap(next, held.edit(from, lens.map(next)))

  const editListeners = useRef(new Set<() => void>())
  const listenEdits = useCallback((changed: () => void) => {
    editListeners.current.add(changed)
    return () => void editListeners.current.delete(changed)
  }, [])

  /** Takes a value whose map's chunks are held already; a stroke's draws the editor again only when its outline changed. */
  const take = (value: T, stroke = false) => {
    stagedRef.current = false
    outlineValue.current = value
    const alone = (v: T) => lens.withMap(v, editedOutline(lens.map(v)))
    base.change(value, stroke ? (drawn, now) => !sameTree(alone(drawn), alone(now)) : undefined)
    for (const changed of [...editListeners.current]) changed()
  }

  const make = (next: T | ((current: T) => T), from: T | undefined, stroke: boolean, retried = false) => {
    try {
      if (typeof next !== 'function') {
        // Made from the draft as drawn: compared with anything newer, it would take back what was painted since.
        take(outlined(lens.map(from ?? draft), next))
        return
      }
      const whole = latest()
      take(outlined(lens.map(from ?? whole), (next as (current: T) => T)(whole)), stroke)
    } catch (err) {
      if (!(err instanceof ChunksNotHeld)) throw err
      // What the edit needs is loaded; an edit made from the draft as it is then is made again (once), one made from an older map can't be.
      const retry = typeof next === 'function' && from === undefined && !retried
      held
        .pin(PIN, err.areas)
        .then(() => {
          if (retry) make(next, undefined, stroke, true)
          else failed('Could not change the map')(err)
        })
        .catch(failed('Could not load the parts of the map this change needs'))
        .finally(() => held.unpin(PIN))
    }
  }

  const change = (next: T | ((current: T) => T), from?: T) => make(next, from, false)

  const stage = (next: (current: T) => T, retried = false) => {
    try {
      const whole = latest()
      const wasMap = lens.map(whole)
      const value = outlined(wasMap, next(whole))
      if (!sameSpaceBounds(wasMap, lens.map(value))) {
        take(value)
        return
      }
      outlineValue.current = value
      stagedRef.current = true
    } catch (err) {
      if (!(err instanceof ChunksNotHeld)) throw err
      held
        .pin(PIN, err.areas)
        .then(() => {
          if (!retried) stage(next, true)
          else failed('Could not change the map')(err)
        })
        .catch(failed('Could not load the parts of the map this change needs'))
        .finally(() => held.unpin(PIN))
    }
  }

  const commitStaged = (finalize?: (current: T) => T) => {
    if (finalize) {
      make(finalize, undefined, true)
      return
    }
    if (!stagedRef.current) return
    take(outlineValue.current, true)
  }

  const flush = async () => {
    commitStaged()
    await base.flush()
  }
  useSaveUnasked(flush)

  const discard = () => {
    stagedRef.current = false
    base.discard()
  }

  // Nothing is changed here until it is saved: a save that fails leaves the draft as it was.
  const saveNow = async (
    next: T | ((current: T) => T),
    write: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>,
    from?: T
  ) => {
    await flush()
    const compute = () => {
      const baseVal = from ?? (typeof next === 'function' ? latest() : draft)
      const nextVal = typeof next === 'function' ? (next as (current: T) => T)(baseVal) : next
      return { nextVal, plan: held.plan(lens.map(baseVal), lens.map(nextVal)) }
    }
    let built: { nextVal: T; plan: ReturnType<HeldMap['plan']> }
    try {
      built = compute()
    } catch (err) {
      if (!(err instanceof ChunksNotHeld) || typeof next !== 'function' || from !== undefined) throw err
      await held.pin(PIN, err.areas)
      try {
        built = compute()
      } finally {
        held.unpin(PIN)
      }
    }
    const { nextVal, plan } = built
    const { value: saved, versions } = await savingParts(plan.outline, plan.edit, () => write(lens.withMap(nextVal, plan.outline), plan.edit), true)
    plan.apply()
    held.saved(plan.edit, versions)
    stagedRef.current = false
    outlineValue.current = saved
    base.reset(saved)
  }

  const hold = async (areas: readonly SpaceArea[], name = PIN_AREA, skip?: ChunkSkip): Promise<T> => {
    await held.pin(name, areas, skip)
    return latest()
  }

  const reset = (value: T) => {
    stagedRef.current = false
    outlineValue.current = value
    base.reset(value)
  }

  return { draft, latest, change, stage, commitStaged, saveNow, hold, release: (name = PIN_AREA) => held.unpin(name), reset, flush, discard, listenEdits, saving: base.saving }
}
