import { createContext, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { chunkPictureSize, tilesInView, type HeldMap } from '@shared/mapLayers'
import type { FarPicture, MapData, MapSpace } from '@shared/maps'
import { findMapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { overviewLevel } from '@shared/mapLayers/overview'
import { OverviewPictures } from './OverviewPictures'
import { ChunkPictures } from '../../game/map/ChunkPictures'
import { layersDrawnFromAfar } from './layerTypes'
import { useViewArea, useViewZoom } from '../space/viewZoom'
import { noteFailure } from '../../store/problems'
import { useMapLoadGate } from './MapLoadGate'

/** The held map a canvas draws from (its layers' tiles read where they are held), the space of it shown, how often its chunks changed, and its far pictures. */
export interface HeldLayersValue {
  held: HeldMap
  space: string
  changes: number
  pictures: ChunkPictures
  /** True while the space is drawn from its overview or far picture rather than live tile chunks. */
  fromAfar: boolean
}

const HeldLayers = createContext<HeldLayersValue | null>(null)

/** The held map the layers drawn here read from; null for a map that holds everything. */
export const useHeldLayers = (): HeldLayersValue | null => useContext(HeldLayers)

/** How often a set of chunk pictures changed, to draw again when it does. */
export const usePictureChanges = (pictures: ChunkPictures): number =>
  useSyncExternalStore(
    (changed) => pictures.listen(changed),
    () => pictures.changes
  )

/**
 * Reads the chunks in view (and one around them) of one space of a held map, and keeps those a screen further out too, so panning
 * back reads nothing again; the rest are let go. Far out, a layer's chunk already drawn as a picture big enough is
 * neither read nor kept: it is drawn from its picture.
 */
function HoldInView({ held, space, pictures }: { held: HeldMap; space: string; pictures: ChunkPictures }) {
  const name = useId()
  useEffect(() => () => held.dropView(name), [held, name])
  const area = useViewArea()
  const zoom = useViewZoom()
  const gate = useMapLoadGate()
  // Chunks changed in the store are let go and their pictures drawn again; the ones in view are read again.
  const [refreshes, setRefreshes] = useState(0)
  useEffect(
    () =>
      held.listenRefresh((_areas, chunks) => {
        pictures.markStale(chunks)
        setRefreshes((n) => n + 1)
      }),
    [held, pictures]
  )
  const size = chunkPictureSize(zoom, held.outline.tile)
  // A space with a far picture, or drawn from its overview, shows that instead of the layers drawn from afar, which then need nothing held.
  const fromAfar = Boolean(farPictureOf(held, space)) || overviewShown(held, space, zoom) !== null
  const afar = useMemo(() => (fromAfar ? layersDrawnFromAfar(held.outline.layers) : new Set<string>()), [held.outline, fromAfar])
  useEffect(() => {
    if (!area) return
    const seen = tilesInView(area, held.outline.tile)
    const view = [{ ...seen, space }]
    const kept = [{ space, column: seen.column - seen.columns, row: seen.row - seen.rows, columns: seen.columns * 3, rows: seen.rows * 3 }]
    const skip = size === null ? undefined : (layer: string, key: string) => afar.has(layer) || pictures.covers(layer, key, size)
    held
      .need(view, skip)
      .then(() => held.keepView(name, kept, skip))
      .catch(noteFailure('maps', 'Could not read the map'))
      .finally(() => gate?.setChunksReady())
  }, [held, space, name, area, size, refreshes, pictures, afar, gate])
  return null
}

/** A space's far picture; none for a space the held map doesn't have (yet). */
const farPictureOf = (held: HeldMap, space: string): FarPicture | undefined => mapSpaces(held.outline).find((l) => l.id === space)?.farPicture

/** The overview level a space of a held map is drawn from at a zoom: null for one with a far picture, no stored overview, or seen close. */
const overviewShown = (held: HeldMap, space: string, zoom: number): number | null =>
  held.overview && !farPictureOf(held, space) ? overviewLevel(zoom, held.outline.tile) : null

/** A space's overview, drawn while it is seen from afar. */
function OverviewInView({ held, space }: { held: HeldMap; space: string }) {
  const level = overviewShown(held, space, useViewZoom())
  return level === null ? null : <OverviewPictures held={held} space={space} level={level} />
}

/** Draws its children from one space of a held map: the layers inside read their tiles from it, and only that space's chunks in view are read. */
export function HeldMapLayers({ held, space, children }: { held: HeldMap | null | undefined; space: string; children: ReactNode }) {
  const changes = useSyncExternalStore(
    (changed) => held?.listen(changed) ?? (() => undefined),
    () => held?.changes ?? 0
  )
  const zoom = useViewZoom()
  const pictures = useMemo(() => new ChunkPictures(), [held])
  if (!held) return <>{children}</>
  const fromAfar = Boolean(farPictureOf(held, space)) || overviewShown(held, space, zoom) !== null
  return (
    <HeldLayers.Provider value={{ held, space, changes, pictures, fromAfar }}>
      <HoldInView held={held} space={space} pictures={pictures} />
      <OverviewInView held={held} space={space} />
      {children}
    </HeldLayers.Provider>
  )
}

/** The space an editor edits as it is held right now, for what is drawn over its layers: changes as chunks are read and let go. */
const LiveMap = createContext<MapSpace | null>(null)

/**
 * Gives what is drawn inside it the space as held now (`live`, its `space`), drawn again as chunks are read and let go, so only it is
 * drawn again then and not the whole editor (whose own copy changes only when the map is edited or saved).
 */
export function LiveMapLayers({ held, live, space, children }: { held: HeldMap | null | undefined; live: (() => MapData) | undefined; space: string; children: ReactNode }) {
  const map = useHeldLive(held, live, space)
  return <LiveMap.Provider value={map}>{children}</LiveMap.Provider>
}

/** One space of the map edited as held now (`live`), made again as `held` reads and lets go chunks; null without either, or once the map no longer has it. */
export function useHeldLive(held: HeldMap | null | undefined, live: (() => MapData) | undefined, space: string): MapSpace | null {
  const changes = useSyncExternalStore(
    (changed) => held?.listen(changed) ?? (() => undefined),
    () => held?.changes ?? 0
  )
  return useMemo(() => (held && live ? findMapSpace(live(), space) : null), [held, live, space, changes])
}

/** `map` as held now, when it is the space edited around this (inside `LiveMapLayers`); else `map` itself. */
export function useLiveMap(map: MapSpace): MapSpace {
  const live = useContext(LiveMap)
  return live && live.id === map.id && live.space === map.space ? live : map
}

/** Draws `children` again each time the map edited around it is read or let go a chunk of (inside `LiveMapLayers`). */
export function OnLiveMap({ children }: { children: () => ReactNode }) {
  useContext(LiveMap)
  return <>{children()}</>
}
