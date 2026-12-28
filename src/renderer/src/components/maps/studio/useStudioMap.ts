import { useMemo, useRef, useState } from 'react'
import type { CellChange } from '@shared/game/cellEdits'
import type { CellLoss } from '@shared/game/cellLosses'
import { showName } from '@shared/ids'
import { bakeTarget } from '@shared/mapBake'
import type { MapGraph } from '@shared/mapGraphs'
import type { GraphApply } from '@shared/mapGen/graphApply'
import type { StoredMapRef } from '@shared/mapGen/mapRef'
import { storedMadeSize } from '@shared/mapGen/storedMap'
import type { ChunkVersions, HeldMap, MapEdit } from '@shared/mapLayers'
import { changeMapSpace, findMapSpace, mapSpaces, withNewSpace, withoutSpace } from '@shared/mapLayers/completeMap'
import { NEW_MAP_SIDE } from '@shared/mapLayers/mapSide'
import type { MapData, MapLayerData, MapSpace, MapSpot } from '@shared/maps'
import { useCommandHistory, type EditorCommand } from '../../../lib/commandHistory'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { confirmDelete } from '../../ui'
import { useGroupMove } from '../things'
import type { MapGenerateHost, MapToolContext } from '../tools/MapTool'
import { StoredChange, type StoredChangeHost } from '../storedChange'
import { useMapChangeReview } from '../tools/useMapChangeReview'
import type { TrimHost } from '../tools/trimMap'
import { holdSpaceArea, holdSpaceAreas, type HeldDraft, type MapLens } from '../useHeldDraft'
import { useHeldGiven } from '../useHeldGiven'
import { useMapSpace } from '../useMapSpace'
import { MapEditStep } from './MapEditStep'

/** How many steps back a studio keeps. */
const UNDO_DEPTH = 40
/** Changes typed or dragged in a row join one step. */
const EDIT_RUN = 'edit'
const GRID_OPACITY = 0.22

/** What goes with a map's cells when they are replaced (a world's regions), as an undo step's two ways. */
export interface CellFollow<T> {
  done(value: T): T
  undone(value: T): T
}

/** What makes one studio's map its own: what it edits, where that is stored, and what follows its cells. */
export interface StudioMapSource<T extends object> {
  saved: HeldDraft<T>
  held: HeldMap
  lens: MapLens<T>
  /** Where its canvas is remembered. */
  place: string
  /** The spot it opens on. */
  opening?: MapSpot | null
  target: StoredMapRef
  /** The map's chunks as stored now. */
  chunks: StoredChangeHost['chunks']
  /** `next` (made from `from`) with its map layers grown to hold what the change put past their edge. */
  grown(from: T, next: T): T
  /** What goes with the cells a change replaces. */
  lossesOf(removed: string[]): Promise<CellLoss[]>
  follow?(value: T, cells: CellChange): CellFollow<T>
  /** Opens with the generator on. */
  generating?: boolean
}

/** The parts of a tool's context that are the same in every studio; `map` is each context's own getter over `latestSpace`. */
type SharedToolHost = Pick<MapToolContext, 'zoom' | 'holdMap' | 'holdsTile' | 'holdChunks' | 'releaseChunks'>

/**
 * What every studio that edits a map is built on: the map layer worked on and going between them, edits (each an undo
 * step, the map growing to hold them), graphs run into the stored map, the generator, the tile grid and what its tools
 * share. Map Studio gives it a map template, World Studio a world's copy of a map; a fix made here is in both.
 */
export function useStudioMap<T extends object>(source: StudioMapSource<T>) {
  const { saved, held, lens, place, target } = source
  const { latest } = saved
  const map = lens.map(saved.draft)
  const history = useCommandHistory(`studio-map:${place}`, { maxDepth: UNDO_DEPTH })

  const shownSpace = useMapSpace(map, place, source.opening ?? null)
  const space = shownSpace.space
  const spaceId = space?.space ?? null
  /** The map layer worked on, as held now, for work between renders; one just removed is as last drawn until the next render picks another. */
  const latestSpace = (): MapSpace => {
    if (!space) throw new Error(`${showName(map.name)} has no map layer to work on.`)
    return findMapSpace(lens.map(latest()), space.space) ?? space
  }
  /** `value` with the map layer worked on changed by `edit`. */
  const inSpace = (value: T, edit: (s: MapSpace) => MapSpace): T =>
    spaceId ? lens.withMap(value, changeMapSpace(lens.map(value), spaceId, edit)) : value

  /** The step changes being made belong to. */
  const step = useRef<MapEditStep<T> | null>(null)
  const newStep = (label: string, mergeKey?: string) =>
    new MapEditStep<T>(label, { lens, latest: saved.latest, change: (next) => saved.change(next) }, mergeKey)
  /** Starts an undo step, which every `live` change after it joins. */
  const begin = (label = 'Edit', mergeKey?: string) => {
    step.current = newStep(label, mergeKey)
    history.record(step.current)
  }
  /**
   * A change that joins the step begun last (a stroke in progress): a value made from `from` (by default the draft), or a
   * function of the latest value, made again once what it reaches is loaded. Map layers grow to hold what it put past their edge.
   */
  const live = (update: T | ((current: T) => T), from?: T) => {
    const joins = step.current
    const made = (was: T, next: T): T => {
      const value = source.grown(was, next)
      joins?.saw(value)
      return value
    }
    if (typeof update === 'function') saved.change((current) => made(from ?? current, (update as (current: T) => T)(current)), from)
    else saved.change(made(from ?? saved.draft, update), from)
  }
  /** A change as one undo step; ones made in a row (typing, dragging a value) join it. */
  const change = (update: T | ((current: T) => T), label?: string) => {
    begin(label, EDIT_RUN)
    live(update)
  }
  /** A change as an undo step of its own. */
  const commit = (update: T | ((current: T) => T), label?: string) => {
    begin(label)
    live(update)
  }
  /** A change saved at once by `write`, as an undo step of its own once it is. */
  const saveStep = async (next: T, write: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>, label = 'Edit') => {
    const made = newStep(label)
    await saved.saveNow(source.grown(saved.draft, next), write)
    made.saw(latest())
    step.current = null
    history.record(made)
  }
  /** Puts a step already done on the history; what changes after it is not part of the step before. */
  const record = (command: EditorCommand) => {
    step.current = null
    history.record(command)
  }

  const goTo = shownSpace.goTo
  /** Adds an empty map layer and goes to it. */
  const addMapLayer = (): MapLayerData => {
    const made = withNewSpace(map, `Map ${mapSpaces(map).length + 1}`, NEW_MAP_SIDE, NEW_MAP_SIDE)
    commit(lens.withMap(saved.draft, made.map), 'New map layer')
    goTo(made.layer)
    return made.layer
  }
  /** Confirms and deletes a map layer (running `beforeRemove` first, e.g. ejecting party members to the main map). */
  const removeMapLayer = (layer: MapLayerData, beforeRemove?: () => Promise<string | void>): void => {
    const remaining = mapSpaces(lens.map(latest())).filter((s) => s.id !== layer.id)
    if (remaining.length === 0) {
      toast.info('Cannot delete the last map layer')
      return
    }
    confirmDelete(
      `Delete map layer "${layer.name}"?`,
      beforeRemove
        ? 'Any player characters or party members on this layer will be safely moved to the main map first.'
        : 'All tiles, objects, and zones on this map layer will be removed.',
      async () => {
        try {
          const note = await beforeRemove?.()
          const nextMap = withoutSpace(lens.map(latest()), layer.id)
          commit(lens.withMap(latest(), nextMap), `Delete map layer ${layer.name}`)
          if (spaceId === layer.id && remaining[0]) goTo(remaining[0])
          toast.info(`Deleted map layer "${layer.name}"`, note || undefined)
        } catch (err) {
          failed(`Could not delete map layer "${layer.name}"`)(err)
        }
      }
    )
  }

  // A picked group dragged together: one step from where the drag began.
  const moveGroup = useGroupMove(
    space,
    (edit) =>
      saved.change((current) => {
        const next = lens.withMap(current, edit(lens.map(current)))
        step.current?.saw(next)
        return next
      }),
    () => begin('Move')
  )

  const changeReview = useMapChangeReview(source.lossesOf)
  /** Where the map's stored changes go, and how the studio follows them: the held chunks and the draft as stored now. */
  const storedHost: StoredChangeHost = {
    target,
    chunks: source.chunks,
    settled: ({ after }) => {
      held.refresh(after.map, after.layers)
      saved.reset(lens.withMap(latest(), after.map))
    }
  }
  /**
   * A graph run into the stored map a batch of chunks at a time (edits not saved yet are saved first): kept at once as
   * one undo step, or, to `review`, shown with the cells it replaced and what goes with them until kept or dropped
   * (taken back).
   */
  const applyStored = async (apply: Omit<GraphApply, 'target'>, review: boolean) => {
    await changeReview.leave()
    await saved.flush()
    const made = await StoredChange.apply(storedHost, apply)
    const put = () => {
      const follow = source.follow?.(latest(), made.cells)
      if (follow) saved.change(follow.done)
      record(made.command(apply.label, follow && { done: () => saved.change(follow.done), undone: () => saved.change(follow.undone) }))
    }
    if (!review) return put()
    changeReview.propose({
      label: apply.label,
      cells: made.cells,
      before: made.before(),
      put,
      leave: () => made.flip().then(() => made.forget()),
      forget: () => made.forget()
    })
  }

  /** The generator while it is open, on `graph` when given, else on the map's own. */
  const [generator, setGenerator] = useState<{ graph?: MapGraph } | null>(() => (source.generating ? {} : null))
  const openGenerator = (graph?: MapGraph) => setGenerator(graph ? { graph } : {})
  const closeGenerator = () => setGenerator(null)
  /** The map layer worked on: what generating goes into. */
  const mapLayer = useMemo(() => (spaceId ? (mapSpaces(map).find((l) => l.id === spaceId) ?? null) : null), [map, spaceId])
  // A graph that changes a map is given what that map layer was made with, read an area at a time.
  const given = useHeldGiven(saved, lens, held, mapLayer)
  /** The size of the land the generator last made there, however far the map has grown since. */
  const madeSize = storedMadeSize(bakeTarget(map, mapLayer?.id)?.made)

  const [zoom, setZoom] = useState(1)
  const [showGrid, setShowGrid] = useState(false)
  const [gridOpacity, setGridOpacity] = useState(GRID_OPACITY)
  const [sizeOpen, setSizeOpen] = useState(false)
  const [mutatorOpen, setMutatorOpen] = useState(false)

  const toolHost: SharedToolHost = {
    zoom,
    holdMap: (area) => holdSpaceArea(saved, lens, latestSpace(), area),
    holdsTile: (layer, column, row) => held.holdsTile(layer, column, row),
    holdChunks: async (layer, keys, name) => void (await saved.hold(held.chunkAreas(layer, keys), name)),
    releaseChunks: (name) => saved.release(name)
  }
  const trimHost: Pick<TrimHost, 'held' | 'hold'> = {
    held,
    hold: (areas) => holdSpaceAreas(saved, lens, latestSpace().space, areas)
  }
  const generateHost: MapGenerateHost = {
    current: (): MapData => lens.map(latest()),
    apply: (apply) => applyStored({ ...apply, ...(mapLayer ? { into: mapLayer.id } : {}) }, true),
    applyProposed: changeReview.apply,
    into: () => mapLayer?.id,
    openGenerator
  }

  return {
    saved,
    held,
    map,
    place,
    history,
    space,
    spaceId,
    mapLayer,
    focus: shownSpace.focus,
    goTo,
    lookAt: shownSpace.lookAt,
    addMapLayer,
    removeMapLayer,
    latestSpace,
    inSpace,
    begin,
    live,
    change,
    commit,
    saveStep,
    record,
    moveGroup,
    changeReview,
    applyStored,
    generator,
    openGenerator,
    closeGenerator,
    given,
    madeSize,
    zoom,
    setZoom,
    /** The tile grid's strength for the canvas; null when it is off. */
    grid: showGrid ? gridOpacity : null,
    showGrid,
    setShowGrid,
    gridOpacity,
    setGridOpacity,
    sizeOpen,
    setSizeOpen,
    mutatorOpen,
    setMutatorOpen,
    toolHost,
    trimHost,
    generateHost
  }
}

export type StudioMap<T extends object> = ReturnType<typeof useStudioMap<T>>
/** A studio's map whatever it edits, for the pieces every studio shows. */
export type AnyStudioMap = Pick<
  StudioMap<never>,
  | 'map' | 'space' | 'mapLayer' | 'history' | 'zoom' | 'held' | 'spaceId' | 'given' | 'madeSize' | 'generator' | 'openGenerator' | 'closeGenerator'
  | 'applyStored' | 'showGrid' | 'setShowGrid' | 'gridOpacity' | 'setGridOpacity' | 'sizeOpen' | 'setSizeOpen' | 'mutatorOpen' | 'setMutatorOpen'
>
