import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { HeldMap, type MapOutline, type WorldMapOutline } from '@shared/mapLayers'
import type { MapData, WorldMapUse } from '@shared/maps'
import { engine } from '../../lib/ipc'
import { noteFailure } from '../../store/problems'
import { windowWork } from '../../store/work'
import { useLive } from '../../lib/useLive'

/** A world's maps without their chunks (to be read a chunk at a time), how the world uses each (with only its outline), and what could not be read. */
export interface WorldOutlines {
  outlines: WorldMapOutline[]
  uses: WorldMapUse[]
  errors: string[]
}

/** Every one of a world's maps without its chunks, to be read a chunk at a time, and what could not be read; no maps without a world. */
export function useWorldMapOutlines(world: string | null): WorldOutlines | null {
  const result = useLive(async () => {
    if (!world) return { world, data: { outlines: [], uses: [], errors: [] } }
    try {
      const data = await engine('worlds.mapOutlines', { id: world })
      return { world, data: { ...data, uses: data.outlines.map((o) => o.use) } }
    } catch (err) {
      return { world, data: { outlines: [], uses: [], errors: [err instanceof Error ? err.message : String(err)] } }
    }
  }, ['worlds.changed', 'saves.changed'], [world])
  return result?.world === world ? result.data : null
}

/** A map read without its chunks: `outline` is null while it loads, false once it is gone (or couldn't be read, with `error`). */
export interface MapOutlineRead {
  outline: MapOutline | false | null
  error: string | null
}

/** A map without its chunks, to be read a chunk at a time; read again when the stored map changes. */
export function useMapOutline(id: string): MapOutlineRead {
  const result = useLive(async () => {
    try {
      return { id, outline: (await engine('maps.outline', { id })) ?? (false as const), error: null }
    } catch (err) {
      noteFailure('maps', 'Could not open map ' + id)(err)
      return { id, outline: false as const, error: err instanceof Error ? err.message : String(err) }
    }
  }, 'maps.changed', [id])
  return result?.id === id ? result : { outline: null, error: null }
}

/** A map without its chunks, as named inside a world (one of its own maps, by id) or, without one, in Map Studio; null when there is none. */
export const readMapIn = async (world: string | null, id: string): Promise<MapData | null> =>
  (world ? (await engine('worlds.mapOutline', { id: world, map: id }))?.use.instance : (await engine('maps.outline', { id }))?.map) ?? null

/** `readMapIn`, read again when the stored map changes. */
export function useMapIn(world: string | null, id: string): MapData | null {
  const read = useLive(async () => ({ world, id, map: id ? await readMapIn(world, id) : null }), ['maps.changed', 'worlds.changed'], [world, id])
  return read?.world === world && read.id === id ? read.map : null
}

/** A map held a chunk at a time, with its outline: what a view of a map draws from. */
export function useHeldMapOf(id: string): { read: MapOutlineRead; held: HeldMap | null } {
  const read = useMapOutline(id)
  return { read, held: useHeldBlueprint(read.outline) }
}

/** A map (not one of a world's) held a chunk at a time; when the stored map changes, only its changed chunks are read again. */
export function useHeldBlueprint(outline: MapOutline | false | null): HeldMap | null {
  const id = outline ? outline.map.id : null
  const held = useMemo(
    () =>
      outline
        ? new HeldMap(
            outline.map,
            outline.layers,
            (want) => engine('maps.chunks', { id: outline.map.id, want }),
            outline.overview ? (layer, level, keys) => engine('maps.overview', { id: outline.map.id, layer, level, keys }) : null,
            windowWork,
            (want) => engine('maps.chunkPictures', { id: outline.map.id, want })
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one held map per stored map (made again once it gets an overview); a newer outline refreshes it below
    [id, outline ? outline.overview : false]
  )
  const version = outline ? outline.version : null
  useEffect(() => {
    if (held && outline && held.outline !== outline.map) held.refresh(outline.map, outline.layers)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the stored map's version
  }, [held, version])
  return held
}

/** One of a world's maps held a chunk at a time, from its outline (nothing of it is read until asked for). */
export const heldWorldMap = (world: string, outline: WorldMapOutline): HeldMap =>
  new HeldMap(
    outline.use.instance,
    outline.layers,
    (want) => engine('worlds.mapChunks', { id: world, map: outline.use.map, want }),
    outline.overview ? (layer, level, keys) => engine('worlds.mapOverview', { id: world, map: outline.use.map, layer, level, keys }) : null,
    windowWork,
    (want) => engine('worlds.mapChunkPictures', { id: world, map: outline.use.map, want })
  )

/** The world's maps held a chunk at a time, each made when first asked for, by map id; null for a map it doesn't have. */
export function useHeldWorldMaps(world: string, outlines: readonly WorldMapOutline[]): (map: string) => HeldMap | null {
  return useMemo(() => {
    const made = new Map<string, HeldMap>()
    return (map: string) => {
      const known = made.get(map)
      if (known) return known
      const outline = outlines.find((o) => o.use.map === map)
      if (!outline) return null
      const held = heldWorldMap(world, outline)
      made.set(map, held)
      return held
    }
  }, [world, outlines])
}

/** One of a world's maps held a chunk at a time; when the stored map changes, only its changed chunks are read again. */
export function useHeldMap(world: string, outline: WorldMapOutline | null | undefined): HeldMap | null {
  const map = outline?.use.map
  const held = useMemo(
    () => (outline ? heldWorldMap(world, outline) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one held map per stored map (made again once it gets an overview); a newer outline refreshes it below
    [world, map, outline?.overview]
  )
  const version = outline?.version
  // The stored map changed: only the chunks whose saved version changed are let go and read again.
  useEffect(() => {
    if (held && outline && held.outline !== outline.use.instance) held.refresh(outline.use.instance, outline.layers)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the stored map's version
  }, [held, version])
  return held
}

/** A held map with the chunks it holds now (painted collision and cells put in), ignoring tile-only background streaming. */
export function useHeldView(held: HeldMap | null): MapData | null {
  useSyncExternalStore(
    (changed) => held?.listenMap(changed) ?? (() => undefined),
    () => held?.mapVersion ?? 0
  )
  return held?.map() ?? null
}
