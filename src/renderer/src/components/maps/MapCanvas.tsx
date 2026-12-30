import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { mapBounds, mapObjects, mapThingKey, objectCenter, PROP_THING, type ConditionGating, type Wire, type PlaceVisitor, type MapData, type MapSpace, type CreatureSpawner } from '@shared/maps'
import type { WorldEntity } from '@shared/world'
import type { Bounds, Point, Shape, ShapeForm, Size } from '@shared/shapes'
import type { TriggerDef } from '@shared/game/triggers'
import { Viewport, type ViewFocus } from '../space/Viewport'
import { boxPlace, boxSvg } from '../space/boxFrame'
import type { ViewCamera } from '../space/ViewCamera'
import { ShapeOverlay } from '../shapes/ShapeOverlay'
import { TriggerOverlay } from './TriggerOverlay'
import { MapPointPickBanner, MapPointPickCanvasLayer } from './MapPointPickOverlay'
import { SpawnerLayer } from './SpawnerLayer'
import { LayerStack } from './LayerStack'
import { HeldMapLayers, LiveMapLayers } from './HeldLayers'
import { MapAreaReadyReporter } from './MapLoadGate'
import { FarMapPicture } from './FarMapPicture'
import { PlaceInsides } from './PlaceInsides'
import { insideAt, type InsideSpot, type PlaceInside } from '@shared/game/placeInsides'
import type { HeldMap } from '@shared/mapLayers'
import { placeShapes } from './placeShapes'
import { PresenceMarkers } from './PresenceMarkers'
import { MapObjects, type MapObjectHandlers } from './mapObjects'
import { MapVfxLayer } from './MapVfxLayer'
import { TokenLayer, tokenSizeOf, type MapToken, type TokenHandlers } from './TokenLayer'
import { collectThings, thingsIn, useThingPicking, LinkLines, OffMarks, PickChip, SelectionRings, type MapThing } from './things'

const NO_OBJECTS: MapObjectHandlers = {}
const NONE: string[] = []

export interface MapCanvasProps {
  /** The space shown: one map layer of a map, at its own 0,0 (`mapSpace`). */
  map: MapSpace
  shapes?: Record<string, ShapeForm>
  cellRegions?: Record<string, string>
  places?: Record<string, WorldEntity>
  placeObjects?: ReadonlyMap<string, string>
  regions?: Record<string, WorldEntity>
  here?: Record<string, PlaceVisitor[]>
  place?: string
  still?: boolean
  focus?: ViewFocus | null
  /** Steers the view from outside and sets its zoom limits and edge (`Viewport`'s `camera`). */
  camera?: ViewCamera
  /** A double-click on an empty spot zooms in on it. */
  zoomOnDoubleClick?: boolean
  /** The viewport's own zoom buttons; off where the surface has its own. */
  controls?: boolean
  suspendHits?: boolean
  /** When set, drags of props, spawners, triggers, tokens, and groups snap to this tile grid (`Alt` inverts). */
  snapTile?: Size
  selected?: string | null
  onPick?: (shape: Shape) => void
  onPickRegion?: (key: string) => void
  onBlank?: (at: Point) => void
  onShapeMenu?: (e: MouseEvent, shape: Shape) => void
  onRegionMenu?: (e: MouseEvent, key: string) => void
  onBlankMenu?: (e: MouseEvent, at: Point) => void
  onCharacterMenu?: (e: MouseEvent, visitor: PlaceVisitor, place: string) => void
  onZoom?: (scale: number) => void
  objects?: MapObjectHandlers
  tokens?: MapToken[]
  onToken?: TokenHandlers
  triggers?: TriggerDef[]
  selectedTrigger?: string | null
  onPickTrigger?: (trigger: TriggerDef) => void
  onMoveTrigger?: (id: string, delta: Point) => void
  onReshapeTrigger?: (id: string, bounds: Bounds) => void
  onTriggerMenu?: (e: MouseEvent, trigger: TriggerDef) => void
  spawners?: CreatureSpawner[]
  selectedSpawner?: string | null
  onPickSpawner?: (spawner: CreatureSpawner) => void
  onMoveSpawner?: (id: string, at: Point) => void
  onSpawnerMenu?: (spawner: CreatureSpawner, e: MouseEvent) => void
  layerGating?: Record<string, ConditionGating>
  propGating?: Record<string, ConditionGating>
  flags?: Record<string, string | number | boolean>
  selection?: string[]
  onSelection?: (keys: string[]) => void
  onSelectionMenu?: (e: MouseEvent, keys: string[]) => void
  /** Dragging one of several picked things moves them all (`done` on release, `'cancel'` on abort). */
  onMoveSelection?: (keys: string[], by: Point, done: boolean | 'cancel') => void
  /** A plain drag on an empty spot draws a selection box (otherwise Shift-drag does). */
  dragSelects?: boolean
  wireDrag?: (from: string, to: string) => void
  intercept?: (thing: MapThing) => boolean
  links?: Wire[]
  linkFocus?: string[]
  linkLabel?: (link: Wire) => string
  onLinkMenu?: (e: MouseEvent, link: Wire) => void
  isOff?: (key: string) => boolean
  /** Drawn over the layers, under what is placed on the map; from the map's 0,0, as `overlay` is (`boxPlace(mapBounds(map))` covers the map). */
  underlay?: ReactNode
  /** A map held a chunk at a time: its layers are drawn from the chunks in view, read as they come into view. */
  held?: HeldMap | null
  /** The map edited as it is held now (with `held`): what `underlay` and `overlay` draw reads it through `useLiveMap`. */
  live?: () => MapData
  /** The maps inside places entered from this one, drawn over their entrances when zoomed in. */
  insides?: MapInsides
  /** A quiet line where the map's ground ends, for editors: working past it makes the map bigger. */
  edge?: boolean
  overlay?: ReactNode
  className?: string
}

/** The maps inside places shown on a map, and what a click on one does. */
export interface MapInsides {
  world: string
  list: readonly PlaceInside[]
  /** A click on a spot of a place's map drawn here; unset, clicks reach what is under it. */
  onEnter?: (spot: InsideSpot) => void
}

export function MapCanvas(props: MapCanvasProps) {
  const {
    map,
    shapes = {},
    places = {},
    here = {},
    place,
    still,
    focus,
    camera,
    zoomOnDoubleClick,
    controls,
    suspendHits = false,
    snapTile,
    selected,
    onBlank,
    onBlankMenu,
    onCharacterMenu,
    onZoom,
    objects = NO_OBJECTS,
    tokens = [],
    onToken = {},
    triggers = [],
    selectedTrigger,
    onPickTrigger,
    onMoveTrigger,
    onReshapeTrigger,
    onTriggerMenu,
    spawners,
    selectedSpawner,
    onPickSpawner,
    onMoveSpawner,
    onSpawnerMenu,
    layerGating,
    propGating,
    flags,
    selection = NONE,
    onSelection,
    onSelectionMenu,
    onMoveSelection,
    dragSelects,
    wireDrag,
    intercept,
    links = [],
    linkFocus = NONE,
    linkLabel,
    onLinkMenu,
    isOff,
    underlay,
    held,
    live,
    insides,
    edge,
    overlay,
    className
  } = props
  const [zoom, setZoom] = useState(1)
  const mapOriginRef = useRef<HTMLDivElement>(null)
  const activeSpawners = spawners ?? map.spawners ?? []
  const standing = useMemo(() => new Set(tokens.map((t) => t.visitor.sheet)), [tokens])
  const marked = (placeKey: string) => (here[placeKey] ?? []).filter((v) => !standing.has(v.sheet))
  const area = useMemo(() => mapBounds(map), [map])
  const allObjects = useMemo(() => mapObjects(map.layers), [map.layers])
  const objectCenters = useMemo(
    () => new Map(allObjects.map((o) => [mapThingKey(PROP_THING, o.id), objectCenter(o, map.layers)])),
    [allObjects, map.layers]
  )
  const shownPlaceShapes = useMemo(
    () => placeShapes(shapes, places).filter((s) => !overlay || s.id !== selected),
    [shapes, places, overlay, selected]
  )
  const things = () => collectThings({ props, zoom })
  const enter = insides?.onEnter
  const claim = enter && insides
    ? (at: Point) => {
        const spot = insideAt(insides.list, zoom, at)
        if (spot) enter(spot)
        return Boolean(spot)
      }
    : undefined
  const picking = useThingPicking({ area, enabled: !suspendHits, things, selection, snapTile, onSelection, onSelectionMenu, wireDrag, intercept, onMoveSelection, claim })
  const effectiveObjects = useMemo<MapObjectHandlers>(
    () => (snapTile && !objects.snapTile ? { ...objects, snapTile } : objects),
    [objects, snapTile]
  )
  const shownLinks = wireDrag ? links : links.filter((l) => linkFocus.includes(l.from) || linkFocus.includes(l.to))
  const needThings = selection.length > 1 || shownLinks.length > 0 || Boolean(isOff)
  const all = needThings ? things() : []
  const rings = selection.length > 1 ? all.filter((t) => selection.includes(t.key)) : []
  const off = isOff ? all.filter((t) => isOff(t.key)) : []

  const blank = (at: Point) => {
    picking.clearChip()
    if (selection.length) onSelection?.([])
    onBlank?.(at)
  }
  const boxSelect = (a: Point, b: Point, add: boolean) => {
    const keys = thingsIn(things(), a, b).map((t) => t.key)
    onSelection?.(add ? [...new Set([...selection, ...keys])] : keys)
  }

  return (
    <Viewport
      bounds={area}
      subject={held && !still ? `${map.id}:${map.space}` : undefined}
      place={place}
      still={still}
      focus={focus}
      camera={camera}
      zoomOnDoubleClick={zoomOnDoubleClick}
      controls={controls}
      onBlank={onBlank || onSelection ? blank : undefined}
      onBlankMenu={onBlankMenu}
      onBoxSelect={onSelection && !suspendHits ? boxSelect : undefined}
      dragSelects={dragSelects}
      onZoom={(scale) => {
        setZoom(scale)
        onZoom?.(scale)
      }}
      className={className}
    >
      <MapAreaReadyReporter />
      <div style={boxPlace(area)} className="absolute" {...picking.handlers}>
        <ShapeOverlay
          size={area}
          origin={area}
          variant="place"
          shapes={shownPlaceShapes}
          selected={selected}
          routed
          marks={(s) => (marked(s.id).length ? <PresenceMarkers visitors={marked(s.id)} onMenu={onCharacterMenu && ((e, v) => onCharacterMenu(e, v, s.id))} /> : null)}
        />
        {/* Everything else is drawn from the map's own 0,0, wherever in the map that is. */}
        <div ref={mapOriginRef} style={{ left: -area.x, top: -area.y }} className="absolute">
        <MapObjects.Provider value={effectiveObjects}>
          <HeldMapLayers held={held} space={map.space} camera={camera}>
            <FarMapPicture map={map} />
            <LayerStack map={map} gating={layerGating} propGating={propGating} flags={flags} />
          </HeldMapLayers>
          {insides && <PlaceInsides world={insides.world} insides={insides.list} />}
        </MapObjects.Provider>
        <LiveMapLayers held={held} live={live} space={map.space}>{underlay}</LiveMapLayers>
        {edge && (
          <svg {...boxSvg(area)} className="pointer-events-none absolute max-w-none overflow-visible" fill="none">
            <rect x={area.x} y={area.y} width={area.w} height={area.h} className="stroke-line" strokeWidth={1} strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        {props.placeObjects && allObjects.map(object => {
          const key = props.placeObjects?.get(object.id)
          if (!key || !object.visible) return null
          const at = objectCenter(object, map.layers)
          const visitors = marked(key)
          return <div key={key} style={{ left: at.x, top: at.y }}
            className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1">
            <span className="tone-panel-90 px-1 text-xs text-ink">{String(places[key]?.Name ?? key)}</span>
            {visitors.length > 0 && <PresenceMarkers visitors={visitors} onMenu={onCharacterMenu && ((e, v) => onCharacterMenu(e, v, key))} />}
          </div>
        })}
        {triggers.length > 0 && (
          <TriggerOverlay
            area={area}
            triggers={triggers}
            objectCenters={objectCenters}
            selected={selectedTrigger}
            snapTile={snapTile}
            onPick={onPickTrigger}
            onMove={suspendHits ? undefined : onMoveTrigger}
            onReshape={suspendHits ? undefined : onReshapeTrigger}
            onMenu={onTriggerMenu}
            routed
          />
        )}
        {activeSpawners.length > 0 && (
          <SpawnerLayer spawners={activeSpawners} selectedId={selectedSpawner ?? null} snapTile={snapTile} onSelect={onPickSpawner ?? (() => {})} onMove={onMoveSpawner ?? (() => {})} onMenu={onSpawnerMenu} />
        )}
        {tokens.length > 0 && <TokenLayer tokens={tokens} handlers={onToken} mapSize={tokenSizeOf(map)} snapTile={snapTile} />}
        {off.length > 0 && <OffMarks things={off} />}
        {shownLinks.length > 0 && <LinkLines area={area} links={shownLinks} things={all} label={linkLabel} onMenu={onLinkMenu} />}
        {rings.length > 0 && <SelectionRings things={rings} />}
        {picking.chip && <PickChip chip={picking.chip} />}
        <MapPointPickCanvasLayer mapArea={area} />
        </div>
      </div>
      <div style={boxPlace(area)} className="pointer-events-none absolute">
        <MapPointPickBanner />
      </div>
      <LiveMapLayers held={held} live={live} space={map.space}>{overlay}</LiveMapLayers>
      {!still && <MapVfxLayer map={map} originRef={mapOriginRef} camera={camera} zoom={zoom} />}
    </Viewport>
  )
}
