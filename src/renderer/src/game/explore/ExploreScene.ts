import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { STANCE_BADGE, type FactionStance } from '@shared/game/factions'
import type { GameSave } from '@shared/game/save'
import { Container, Graphics } from 'pixi.js'
import { asToken, isBeingMapObject, mapBounds, spaceArea, type MapData, type MapSpace, type ObjectLayerData, type PlaceVisitor } from '@shared/maps'
import { sameArea } from '@shared/mapLayers/area'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { formHas, shapeBounds, smallestAt, type Bounds, type Point } from '@shared/shapes'
import type { TriggerDef } from '@shared/game/triggers'
import type { MapNav } from '@shared/game/nav'
import type { HeldMap } from '@shared/mapLayers'
import { noteFailure } from '../../store/problems'
import { GameEntity, type Catalog, type ClockState } from '@shared/game/core'
import { heldItems, recordHealth, resourcesOf } from '@shared/game/components'
import type { MapToken } from '../../components/maps/TokenLayer'
import type { GameEngine } from '../engine/GameEngine'
import type { PointerHit } from '../engine/Input'
import type { Scene } from '../engine/Scene'
import type { View } from '../engine/Camera'
import { themeColour } from '../engine/theme'
import { EventBus } from '../engine/EventBus'
import { MapView } from '../map/MapView'
import { PlaceLabel } from './PlaceLabel'
import { PlaceAreas } from './PlaceAreas'
import { RegionEdges } from './RegionEdges'
import { TokenView, redrawTokens, type TokenBar, type TokenRole } from './TokenView'
import { MapHold } from './MapHold'
import { PLAY_WORK_AREA } from '@shared/game/playWork'
import { windowWork } from '../../store/work'
import type { WorkHandle } from '@shared/work'
import { MoveMarker } from './MoveMarker'
import { Walk } from './Walk'
import { WorldClock, type ClockView } from './WorldClock'
import { PlaceInsideViews, type InsideChunks } from './PlaceInsideViews'
import { insideAt, type InsideSpot, type PlaceInside } from '@shared/game/placeInsides'

export interface ExploreData {
  /** The space played: one map layer of the map, at its own 0,0. */
  map: MapSpace
  /** The map's chunks, read as they come into use. */
  held: HeldMap
  /** Which region owns each of the map's cells, drawn as soft edges. */
  cellRegions?: Readonly<Record<string, string>>
  /** The region the player is in; its edges come forward on crossing into it. */
  hereRegion?: string | null
  entrances: Record<string, Point>
  tokens: MapToken[]
  markers: Record<string, PlaceVisitor[]>
  mine: string | null
  catalog: Catalog | null
  save: { id: string; clockId: string; clock: ClockState; longRestAt: number | null } | null
  triggers: TriggerDef[]
  used: string[]
  thingFlags?: Record<string, Record<string, string | number | boolean>>
  tileFeet?: number
  aiming?: boolean
  aimRange?: number
  splashCenter?: Point | null
  splashRadius?: number
  highlightedTargetIds?: readonly string[]
  activeActorId?: string | null
  stances?: ReadonlyMap<string, FactionStance>
  voyages?: GameSave['voyages']
  partyIds?: readonly string[]
  partyTravelMode?: 'crest' | 'group'
  cameraFollow?: boolean
  /** How many chunks around the view and the party are held (a setting). */
  chunkRing?: number
  planWalk?: (start: Point, path: Point[]) => number | null
  walkSpeedMultiplier?: number
  /** The maps inside places entered from here, drawn over their entrances when zoomed in. */
  insides?: readonly PlaceInside[]
  /** How those maps' chunks are read; unset, none is drawn. */
  insideChunks?: InsideChunks
}

export interface ExploreEvents {
  place: { key: string | null; hit: PointerHit }
  token: { token: MapToken; hit: PointerHit }
  tokenHover: { token: MapToken | null }
  tokenMenu: { token: MapToken; hit: PointerHit }
  tokenMove: { sheet: string; at: Point }
  partyFollow: { positions: Record<string, Point> }
  arrive: { sheet: string; at: Point; place: string | null; feet: number; seconds?: number }
  time: ClockView | null
  trigger: { id: string; sheet: string }
  /** The walker stepped off one collision patch onto another: the types left and entered ('' for none). */
  ground: { sheet: string; left: string; entered: string }
  object: { object: ObjectLayerData; hit: PointerHit }
  objectMenu: { object: ObjectLayerData; hit: PointerHit }
  objectHover: { object: ObjectLayerData | null }
  /** A spot on a place's map drawn over its entrance was clicked. */
  inside: { spot: InsideSpot; hit: PointerHit }
  blankMenu: { hit: PointerHit }
  camera: View
  /** Whether the map in view is drawn yet (its chunks on screen read and painted); false again for another map. */
  shown: boolean
}

const TOKEN_SMALLEST = 40
const MARKER_SIDE = 20
const MARKER_GAP = 4
const WALK_TILES_PER_SECOND = 4

/** A collision patch underfoot (its joined id) and its type ('' for none). */
interface Ground {
  patch: number
  type: string
}
const FOLLOW_EDGE = 0.25
const NIGHT_DARKNESS = 0.55
const NIGHT_COLOUR = '#05070f'

const MIN_VISIBLE_OVERLAP = 48

function isViewVisible(view: View, area: Bounds, screen: { width: number; height: number }): boolean {
  if (!(view.zoom > 0) || area.w <= 0 || area.h <= 0 || screen.width <= 0 || screen.height <= 0) return false
  const left = view.x + area.x * view.zoom
  const top = view.y + area.y * view.zoom
  const overlapX = Math.min(screen.width, left + area.w * view.zoom) - Math.max(0, left)
  const overlapY = Math.min(screen.height, top + area.h * view.zoom) - Math.max(0, top)
  return overlapX >= Math.min(MIN_VISIBLE_OVERLAP, area.w * view.zoom) && overlapY >= Math.min(MIN_VISIBLE_OVERLAP, area.h * view.zoom)
}

export class ExploreScene implements Scene {
  readonly root = new Container()
  readonly events = new EventBus<ExploreEvents>()
  private engine!: GameEngine
  private mapView: MapView | null = null
  /** The map as last drawn, over a newer drawing of it until that is painted, so a saved change never blanks the stage. */
  private leavingView: MapView | null = null
  /** The map view whose chunks on screen are all read. */
  private readView: MapView | null = null
  private tokenLayer = new Container()
  private tokens = new Map<string, TokenView>()
  private markers = new Map<string, TokenView>()
  private label: PlaceLabel | null = null
  private zoom = 0
  private lastCamera: View | null = null
  /** The map view whose chunks on screen were last painted. */
  private shownMap: MapView | null = null
  /** The held map last made into the space played, and that space. */
  private heldSpaceOf: { from: MapData; space: MapSpace } | null = null
  private gone = false
  /** What of the map is held (on screen and along the walk), and its walking grid. */
  private hold: MapHold | null = null
  /** Counts walks asked for, so a route found after a newer walk (or a stop) is dropped. */
  private walkTurn = 0
  /** The part of the map last on screen (map pixels). */
  private lastArea: Bounds | null = null
  private walk: { seconds?: number; view: TokenView; walk: Walk; onArrive?: () => void } | null = null
  /** The patch the walker stands on while walking. */
  private ground: Ground | null = null
  private marker: MoveMarker | null = null
  private clock: WorldClock | null = null
  private clockFor = ''
  private night = new Graphics()
  private aimOverlay = new Graphics()
  private triggerAreas: PlaceAreas | null = null
  private regionEdges: RegionEdges | null = null
  private insideViews: PlaceInsideViews | null = null
  private inside = new Set<string>()
  private leaderTrail: Point[] = []
  private lastPartyMode: 'crest' | 'group' | null = null
  /** Whether the map in view is drawn yet (`shown`). */
  private drawn = false

  constructor(
    private data: ExploreData,
    private start: View | null
  ) {}

  enter(engine: GameEngine): void {
    this.engine = engine
    // A new stage starts undrawn until its chunks on screen are read and painted.
    this.drawn = false
    this.events.emit('shown', false)
    const area = mapBounds(this.data.map)
    engine.camera.setArea(area, this.data.map.tile)
    if (this.start && isViewVisible(this.start, area, engine.app.screen)) engine.camera.set(this.start)
    else {
      engine.camera.fit(false)
      // A map too big to show whole opens on the player, not on its middle.
      const mine = this.data.tokens.find((t) => t.visitor.sheet === this.data.mine)
      if (mine && !engine.camera.fitsWhole) engine.camera.centerOn(mine.at, false)
    }
    this.marker = new MoveMarker(engine)
    this.triggerAreas = new PlaceAreas(engine, 'purple')
    this.aimOverlay.eventMode = 'none'
    this.night.eventMode = 'none'
    this.regionEdges = new RegionEdges(engine)
    this.ensureHold()
    this.holdParty()
    this.walking().catch(noteFailure('play', 'Could not work out the ways across the map'))
    this.regionEdges.set(this.heldSpace(), this.data.cellRegions, this.data.hereRegion ?? null)
    if (this.data.insideChunks) {
      this.insideViews = new PlaceInsideViews(engine, this.data.insideChunks)
      this.root.addChild(this.insideViews.root)
    }
    this.root.addChild(this.regionEdges.root, this.triggerAreas.root, this.aimOverlay, this.marker.root, this.tokenLayer, this.night)
    this.label = new PlaceLabel(engine)
    engine.input.blank = {
      tap: (hit) => {
        this.events.emit('place', { key: null, hit })
      },
      menu: (hit) => {
        if (this.data.aiming || !this.walkTo(hit.world)) {
          this.events.emit('blankMenu', { hit })
        }
      },
      hover: (world) => {
        this.events.emit('tokenHover', { token: null })
        const trigger = world ? this.triggerAt(world) : null
        this.triggerAreas?.hover(trigger?.id ?? null)
        this.label?.show(trigger ? trigger.name : null, world)
      }
    }
    this.drawMap(true)
    this.sync()
  }

  setData(data: ExploreData): void {
    const redraw = data.map !== this.data.map || data.held !== this.data.held
    const otherArea = data.map.space !== this.data.map.space || !sameArea(spaceArea(data.map), spaceArea(this.data.map))
    this.data = data
    if (!this.engine) return
    // Another space, or this one grown or cut back, is another area to look over; the view stays where it is.
    if (otherArea) this.engine.camera.setArea(mapBounds(data.map), data.map.tile)
    this.ensureHold()
    this.holdParty()
    this.walking().catch(noteFailure('play', 'Could not work out the ways across the map'))
    if (redraw) this.drawMap(false)
    this.regionEdges?.set(this.heldSpace(), data.cellRegions, data.hereRegion ?? null)
    if (this.lastArea) this.insideViews?.look(data.insides ?? [], this.lastArea, this.engine.camera.zoom)
    this.sync()
    this.engine.invalidate()
  }

  /** Says whether the map in view is drawn yet, when that changes. */
  private setDrawn(drawn: boolean): void {
    if (drawn === this.drawn) return
    this.drawn = drawn
    this.events.emit('shown', drawn)
  }

  /** Holds the space's chunks, made again when the map is read afresh or another space is played. */
  private ensureHold(): void {
    if (this.hold?.held === this.data.held && this.hold.space === this.data.map.space) return
    this.hold = new MapHold(this.data.held, this.data.map.space, () => this.chunksChanged(), noteFailure('play', 'Could not read the map again'))
  }

  /** The space as held now (with the cells of the chunks read so far): the same one until the held map changes. */
  private heldSpace(): MapSpace {
    const from = this.data.held.map()
    const space = this.data.map.space
    const was = this.heldSpaceOf
    if (was && was.from === from && was.space.space === space) return was.space
    const next = mapSpace(from, space)
    this.heldSpaceOf = { from, space: next }
    return next
  }

  /** The chunks around the party (and the ring the setting asks for) are held wherever the view is. */
  private holdParty(): void {
    const hold = this.hold
    if (!hold) return
    hold.setRing(this.data.chunkRing ?? 1)
    const party = new Set([...(this.data.partyIds ?? []), ...(this.data.mine ? [this.data.mine] : [])])
    const at = this.data.tokens.filter((t) => party.has(t.visitor.sheet)).map((t) => t.at)
    hold.around(at).catch(noteFailure('play', 'Could not read the map around the party'))
  }

  /** Chunks were read or let go: what is drawn from them follows. */
  private chunksChanged(): void {
    if (this.gone) return
    this.regionEdges?.set(this.heldSpace(), this.data.cellRegions, this.data.hereRegion ?? null)
    this.showHeld()
    if (this.lastArea) this.regionEdges?.show(this.lastArea)
    this.engine?.invalidate()
  }

  /** Shows what is held of the map now where the camera looks. */
  private showHeld(): void {
    if (!this.lastArea || !this.mapView) return
    this.mapView.show(this.lastArea)
    // Far out, chunks already drawn into their pictures are let go.
    const skip = this.mapView.pictured()
    if (skip) this.hold?.look(this.lastArea, skip).catch(noteFailure('play', 'Could not read the map'))
  }

  /** Reads the chunks on screen `view` needs the tiles of; the map counts as read once they are. */
  private readChunks(view: MapView | null, area: Bounds): void {
    this.hold
      ?.look(area, view?.pictured())
      .then(() => {
        if (!view || view !== this.mapView || this.gone) return
        this.readView = view
        this.showHeld()
        this.finishMap()
      })
      .catch(noteFailure('play', 'Could not read the map'))
  }

  /** Chunks shown from afar have no saved picture: they are drawn from their tiles, so those are read. */
  private tilesNeeded(view: MapView): void {
    if (this.gone || view !== this.mapView || !this.lastArea) return
    if (!this.drawn) this.readView = null
    this.readChunks(view, this.lastArea)
  }

  /** Part of the map in view was painted; once `all` of it is, the drawing it replaces goes. */
  private mapPainted(view: MapView, all: boolean): void {
    if (this.gone || view !== this.mapView) return
    if (all) {
      this.showHeld()
      this.finishMap()
    }
    this.engine.invalidate()
  }

  /** Once the map in view is read and painted: the drawing before it goes, and the stage counts as shown. */
  private finishMap(): void {
    if (this.gone || !this.mapView?.painted || this.readView !== this.mapView) return
    this.leavingView?.destroy()
    this.leavingView = null
    this.setDrawn(true)
  }

  private drawMap(fade: boolean): void {
    const engine = this.engine
    if (!engine) return
    const map = this.data.map
    const held = this.data.held
    const liveBeingObjects = new Set(
      this.data.tokens
        .filter((t) => Boolean(t.being) && t.visitor.game?.template.kind === 'map_object')
        .map((t) => t.visitor.game!.template.id)
    )
    void MapView.load(map, engine.assets, held, (target, object) => {
      if (isBeingMapObject(object) && liveBeingObjects.has(object.id)) {
        target.visible = false
        return
      }
      engine.input.bind(target, {
        tap: (hit) => {
          const spot = insideAt(this.data.insides ?? [], engine.camera.zoom, hit.world)
          if (spot) this.events.emit('inside', { spot, hit })
          else this.events.emit('object', { object, hit })
        },
        menu: (hit) => {
          if (hit.native.shiftKey) {
            this.walkTo(hit.world)
          } else {
            this.events.emit('objectMenu', { object, hit })
          }
        },
        hover: (over) => this.events.emit('objectHover', { object: over ? object : null })
      })
    }).then((view) => {
      if (this.gone || this.data.map !== map || this.data.held !== held) return view.destroy()
      this.replaceMap(view)
      if (fade) {
        view.root.alpha = 0
        engine.tweens.to(view.root, { alpha: 1 }, 0.4)
      }
      this.zoom = 0
      engine.invalidate()
    })
  }

  /** Puts a new drawing of the map under the one before it, which stays until the new one is painted (unless it was of another space). */
  private replaceMap(view: MapView): void {
    const was = this.mapView
    const before = this.leavingView ?? was
    const same = before?.map.id === view.map.id && before.map.space === view.map.space
    for (const old of new Set([this.leavingView, was])) if (old && !(same && old === before)) old.destroy()
    this.leavingView = same ? before : null
    view.onPainted = (all) => this.mapPainted(view, all)
    view.onTilesNeeded = () => this.tilesNeeded(view)
    this.mapView = view
    this.root.addChildAt(view.root, 0)
  }

  private syncClock(): void {
    const save = this.data.save
    const catalog = this.data.catalog
    const def = save && catalog ? (catalog.time(save.clockId) ?? catalog.times()[0] ?? null) : null
    const key = save && def ? `${save.id}:${def.id}:${JSON.stringify(def.clock)}` : ''
    if (key === this.clockFor) {
      if (save) this.clock?.set(save.clock, save.longRestAt)
      return
    }
    this.clockFor = key
    this.clock =
      save && def
        ? new WorldClock(def, save.clock, save.longRestAt, (view) => {
            this.events.emit('time', view)
            this.shade()
          })
        : null
    if (!this.clock) this.events.emit('time', null)
    this.shade()
  }

  private shade(): void {
    const area = mapBounds(this.data.map)
    const dark = this.clock ? (1 - this.clock.daylight) * NIGHT_DARKNESS : 0
    this.night.clear()
    if (dark > 0.01) this.night.rect(area.x, area.y, area.w, area.h).fill({ color: NIGHT_COLOUR, alpha: dark })
    this.engine?.invalidate()
  }

  /** Where the player's character can walk, with the map's routes known; null until the game's collision types have loaded. */
  private async walking(): Promise<MapNav | null> {
    const catalog = this.data.catalog
    const hold = this.hold
    if (!catalog || !hold) return null
    const walker = this.data.tokens.find((t) => t.visitor.sheet === this.data.mine)?.visitor.game ?? null
    return hold.walkingNav(this.data.map, catalog, this.data.thingFlags ?? {}, walker ? GameEntity.fromRecord(walker, catalog) : undefined, walker)
  }

  /** Whether the player's character could stand at a point (its chunk is read first). */
  async canStand(point: Point): Promise<boolean> {
    const nav = await this.walking()
    return nav && this.hold ? this.hold.openAt(nav, point) : false
  }

  /** What the ground at a point costs to cross (1 when the grid isn't ready or the point is off it). */
  private groundCost(at: Point): number {
    const grid = this.hold?.current?.grid
    if (!grid) return 1
    const [c, r] = grid.cellOf(at)
    return grid.held(c, r) ? grid.costAt(c, r) : 1
  }

  /** The collision patch under a point and its type ('' for none); null off the map or before the grid is ready. */
  private groundAt(at: Point): Ground | null {
    const nav = this.hold?.current
    if (!nav) return null
    const [c, r] = nav.grid.cellOf(at)
    return nav.grid.held(c, r) ? { patch: nav.grid.zoneAt(c, r), type: nav.groundAt(c, r) } : null
  }

  /**
   * Finds the player's route to `dest` (reading the chunks along it) and starts walking it; `trim` shortens the route
   * (empty when already there). Shows that there is no way when none is found. A newer walk or a stop drops this one.
   * Reported as Play work while the stage waits on it, which the player can stop before the party sets off.
   */
  private walkRoute(view: TokenView, dest: Point, marker: Point, trim: (path: Point[]) => Point[], onArrive?: () => void, onThere?: () => void, onNoWay?: () => void): Promise<void> {
    const turn = ++this.walkTurn
    return windowWork.run({ label: 'Finding the way', area: PLAY_WORK_AREA, subject: this.data.map.id, cancellable: true }, (work) =>
      this.setOff(work, turn, view, dest, marker, trim, onArrive, onThere, onNoWay)
    )
  }

  /** `walkRoute`'s work: learns the roads, reads the road ahead, then sets off (unless dropped or stopped on the way). */
  private async setOff(work: WorkHandle, turn: number, view: TokenView, dest: Point, marker: Point, trim: (path: Point[]) => Point[], onArrive?: () => void, onThere?: () => void, onNoWay?: () => void): Promise<void> {
    const hold = this.hold
    // A newer walk owns the road it asked for; a stopped one lets the road it read go.
    const dropped = (): boolean => {
      if (turn !== this.walkTurn || this.gone) return true
      if (!work.signal.aborted) return false
      hold?.endWalk()
      return true
    }
    work.phase('Learning the roads')
    const nav = await this.walking()
    if (dropped()) return
    work.phase('Reading the road ahead')
    const raw = nav && hold ? await hold.route(nav, view.at, dest) : null
    if (dropped()) return
    const noWay = () => {
      hold?.endWalk()
      this.marker?.show(marker, false)
      this.engine?.invalidate()
      onNoWay?.()
    }
    if (!raw) return noWay()
    const path = trim(raw)
    if (path.length === 0) {
      hold?.endWalk()
      onThere?.()
      return
    }
    this.inside = this.zonesAt(view.at)
    const seconds = this.data.planWalk?.(view.at, path)
    if (seconds === null) return noWay()
    const speedMult = Math.max(0.2, Math.min(2.5, this.data.walkSpeedMultiplier ?? 1))
    this.walk = { seconds, view, walk: new Walk(view.at, path, WALK_TILES_PER_SECOND * speedMult * this.data.map.tile.w, (p) => this.groundCost(p)), onArrive }
    this.ground = this.groundAt(view.at)
    this.marker?.show(this.walk.walk.end, true)
    this.engine?.invalidate()
  }

  /** A walk went wrong: the road it read is let go (its work already routed the failure to Problems). */
  private walkFailed = () => {
    this.hold?.endWalk()
  }

  /** Says when the walker steps from one patch onto another, so its types' On leave and On enter run once per patch. */
  private crossGround(sheet: string, at: Point): void {
    const now = this.groundAt(at)
    const was = this.ground
    this.ground = now
    if (!now || !was || now.patch === was.patch) return
    this.events.emit('ground', { sheet, left: was.type, entered: now.type })
  }

  private live(): TriggerDef[] {
    const used = new Set(this.data.used)
    return this.data.triggers.filter((t) => !(t.once && used.has(t.id)))
  }

  private triggerAt(point: Point): TriggerDef | null {
    const live = this.live()
    const id = smallestAt(Object.fromEntries(live.map((t) => [t.id, t.shape])), point)
    return live.find((t) => t.id === id) ?? null
  }

  private zonesAt(point: Point): Set<string> {
    return new Set(this.live().filter((t) => formHas(t.shape, point)).map((t) => t.id))
  }

  /** Walks the player to `target`; `onNoWay` hears when no route reaches it (the marker shows it too). */
  walkTo(target: Point, onArrive?: () => void, onNoWay?: () => void): boolean {
    const view = this.data.mine ? this.tokens.get(this.data.mine) : undefined
    if (!view) return false

    const aimed = this.triggerAt(target)
    if (aimed?.fires === 'interact') {
      const bounds = shapeBounds(aimed.shape)
      const center = { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }
      return this.smartApproach(interactionPoint(center, aimed.interactionPoints, 'trigger'), () => {
        this.events.emit('trigger', { id: aimed.id, sheet: view.sheet })
        onArrive?.()
      })
    }
    this.walkRoute(view, target, target, (path) => path, onArrive, undefined, onNoWay).catch(this.walkFailed)
    return true
  }

  private tokenNear(point: Point, excludeKey?: string): TokenView | null {
    const minHit = this.data.map.tile.w * 0.5
    let closest: TokenView | null = null
    let bestDist = Infinity
    for (const view of this.tokens.values()) {
      if (excludeKey && view.key === excludeKey) continue
      const d = Math.hypot(view.at.x - point.x, view.at.y - point.y)
      const hitRadius = Math.max(minHit, view.worldSize / 2)
      if (d <= hitRadius && d < bestDist) {
        bestDist = d
        closest = view
      }
    }
    return closest
  }

  private trimPathToStop(start: Point, path: Point[], target: Point, stopDist: number): Point[] {
    if (path.length === 0) return path
    const trimmed: Point[] = []
    let prev = start
    for (const pt of path) {
      const dPt = Math.hypot(pt.x - target.x, pt.y - target.y)
      if (dPt <= stopDist) {
        const dPrev = Math.hypot(prev.x - target.x, prev.y - target.y)
        if (dPrev > stopDist) {
          const segLen = Math.hypot(pt.x - prev.x, pt.y - prev.y)
          if (segLen > 0.001) {
            // Find exact point along prev->pt where distance to target equals stopDist
            const dx = pt.x - prev.x
            const dy = pt.y - prev.y
            const fx = prev.x - target.x
            const fy = prev.y - target.y
            const a = dx * dx + dy * dy
            const b = 2 * (fx * dx + fy * dy)
            const c = fx * fx + fy * fy - stopDist * stopDist
            const disc = Math.max(0, b * b - 4 * a * c)
            const t = Math.max(0, Math.min(1, (-b - Math.sqrt(disc)) / (2 * a)))
            trimmed.push({ x: prev.x + dx * t, y: prev.y + dy * t })
          }
        }
        return trimmed
      }
      trimmed.push(pt)
      prev = pt
    }
    return trimmed
  }

  smartApproach(target: Point, onReach: () => void, reachDistance?: number): boolean {
    const view = this.data.mine ? this.tokens.get(this.data.mine) : undefined
    if (!view) {
      onReach()
      return false
    }
    const targetView = this.tokenNear(target, view.key)
    const gap = Math.max(4, this.data.map.tile.w * 0.2)
    const minStop = targetView
      ? (view.worldSize + targetView.worldSize) / 2 + gap
      : view.worldSize / 2 + gap
    const stopDist = reachDistance !== undefined ? Math.max(reachDistance, minStop) : minStop

    const distance = Math.hypot(view.at.x - target.x, view.at.y - target.y)
    if (distance <= stopDist) {
      onReach()
      return true
    }

    this.walkRoute(view, target, target, (path) => this.trimPathToStop(view.at, path, target, stopDist), onReach, onReach).catch(this.walkFailed)
    return true
  }

  stopWalk(): void {
    this.walkTurn++
    this.hold?.endWalk()
    if (!this.walk) return
    this.walk.view.stopWalking()
    for (const fKey of this.followerKeys()) {
      this.tokens.get(fKey)?.stopWalking()
    }
    this.marker?.hide()
    this.walk = null
    this.engine?.invalidate()
  }

  private follow(at: Point): void {
    if (!this.data.cameraFollow) return
    const view = this.engine.camera.current
    const screen = this.engine.app.screen
    const x = at.x * view.zoom + view.x
    const y = at.y * view.zoom + view.y
    const inside = x > screen.width * FOLLOW_EDGE && x < screen.width * (1 - FOLLOW_EDGE) && y > screen.height * FOLLOW_EDGE && y < screen.height * (1 - FOLLOW_EDGE)
    if (!inside) this.engine.camera.centerOn(at, true)
  }

  private barsOf(entity: GameEntity | null): TokenBar[] | null {
    if (!entity) return null
    const theme = this.engine.theme
    return resourcesOf(entity).map((r) => ({ value: r.max > 0 ? r.current / r.max : 0, colour: themeColour(theme, r.colour, theme.accent) }))
  }

  private tokenLook(visitor: PlaceVisitor) {
    const theme = this.engine.theme
    if (visitor.sheet && visitor.sheet === this.data.mine) return theme.accent
    const stance = (visitor.faction ? this.data.stances?.get(visitor.faction) : undefined) ?? visitor.disposition
    if (stance) return theme[STANCE_BADGE[stance].tone]
    return visitor.agent ? theme.purple : theme.cyan
  }

  private followerKeys(): string[] {
    const mine = this.data.mine
    const party = this.data.partyIds ?? []
    if (!mine || party.length <= 1) return []
    const set = new Set(party)
    return this.data.tokens
      .filter((t) => Boolean(t.visitor.sheet) && t.visitor.sheet !== mine && set.has(t.visitor.sheet))
      .map((t) => t.visitor.token || t.visitor.sheet)
  }

  private fanPositionsAround(anchor: Point, count: number): Point[] {
    const r = Math.max(36, this.data.map.tile.w * 1.1)
    const out: Point[] = []
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 0.72) + (i - (count - 1) / 2) * 0.68
      out.push({
        x: Math.round(anchor.x + Math.cos(angle) * r),
        y: Math.round(anchor.y + Math.sin(angle) * r)
      })
    }
    return out
  }

  private sampleTrail(distBack: number, fallback: Point): Point {
    const trail = this.leaderTrail
    if (trail.length < 2) return fallback
    let remain = distBack
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i]
      const b = trail[i - 1]
      const seg = Math.hypot(a.x - b.x, a.y - b.y)
      if (seg <= 1e-3) continue
      if (remain <= seg) {
        const t = remain / seg
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      }
      remain -= seg
    }
    return trail[0] ?? fallback
  }

  private sync(): void {
    this.syncClock()
    this.triggerAreas?.set(Object.fromEntries(this.live().map((t) => [t.id, t.shape])), null)
    const base = this.data.map.tile.w * 2
    const partyMode = this.data.partyTravelMode ?? 'crest'
    const followers = this.followerKeys()
    const followerSet = new Set(followers)
    const catalog = this.data.catalog
    const player = this.data.tokens.find((t) => t.visitor.sheet === this.data.mine)?.visitor.game
    const viewer = player && catalog ? GameEntity.fromRecord(player, catalog) : null
    const activePartyCount = followers.length + (this.data.mine ? 1 : 0)
    const companionImages = followers.map((fKey) => this.data.tokens.find((t) => (t.visitor.token || t.visitor.sheet) === fKey)?.visitor.image ?? null)
    const seen = new Set<string>()
    for (const token of this.data.tokens) {
      const key = token.visitor.token || token.visitor.sheet
      const isMine = Boolean(token.visitor.sheet && token.visitor.sheet === this.data.mine)
      const isCompanion = followerSet.has(key)
      const foldedInCrest = partyMode === 'crest' && isCompanion
      const visible = !foldedInCrest && (!token.visitor.hidden || isMine)
      seen.add(key)
      const border = this.tokenLook(token.visitor)
      const role: TokenRole = isMine
        ? 'party'
        : isCompanion
          ? 'companion'
          : token.being
            ? 'being'
            : token.visitor.disposition === 'hostile'
              ? 'hostile'
              : token.visitor.disposition === 'friendly'
                ? 'friendly'
                : 'neutral'
      const record = token.visitor.game
      const entity = record && catalog ? GameEntity.fromRecord(record, catalog) : null
      const voyage = this.data.voyages?.[key]
      const course = voyage?.course
      const heading = course && course.map === course.destinationMap ? Math.atan2(course.end.y - course.start.y, course.end.x - course.start.x) : undefined
      const context = { viewer, heading, aboard: voyage?.aboard.length ?? 0, carried: false }
      const glyphs = entity ? [
        ...entity.comps.flatMap((c) => c.tokenGlyphs(context)),
        ...heldItems(entity).flatMap((item) => item.comps.flatMap((c) => c.tokenGlyphs({ ...context, carried: true })))
      ] : []
      const known = this.tokens.get(key)
      if (known) {
        known.setBorder(border, role)
        known.setBars(this.barsOf(entity))
        known.setGlyphs(glyphs)
        known.setParty(isMine && partyMode === 'crest' ? activePartyCount : 1, isMine && partyMode === 'crest' ? companionImages : [])
        known.root.visible = visible
        known.root.alpha = token.visitor.hidden ? 0.45 : 1
        known.update(token)
        continue
      }
      const view = new TokenView(this.engine, token, { base, smallest: TOKEN_SMALLEST, label: true, border, role })
      view.root.visible = visible
      view.root.alpha = token.visitor.hidden ? 0.45 : 1
      view.setBars(this.barsOf(entity))
      view.setGlyphs(glyphs)
      view.setParty(isMine && partyMode === 'crest' ? activePartyCount : 1, isMine && partyMode === 'crest' ? companionImages : [])
      this.engine.input.bind(view.root, {
        tap: (hit) => {
          this.events.emit('token', { token: view.token, hit })
        },
        menu: (hit) => {
          if (hit.native.shiftKey) {
            this.walkTo(hit.world)
          } else {
            this.events.emit('tokenMenu', { token: view.token, hit })
          }
        },
        drag: token.being ? undefined : {
          move: (at) => {
            if (this.walk?.view === view) this.stopWalk()
            view.drag(at)
          },
          drop: (at) => {
            view.drop()
            const dest = { x: Math.round(at.x), y: Math.round(at.y) }
            this.events.emit('tokenMove', { sheet: key, at: dest })
            if (isMine && followers.length > 0) {
              const positions: Record<string, Point> = {}
              const fanned = this.fanPositionsAround(dest, followers.length)
              followers.forEach((fKey, idx) => {
                positions[fKey] = partyMode === 'crest' ? dest : fanned[idx]
              })
              this.events.emit('partyFollow', { positions })
            }
          },
          cancel: () => view.snapBack()
        }
      })
      view.root.on('pointerover', () => {
        view.setHovered(true)
        this.events.emit('tokenHover', { token: view.token })
      })
      view.root.on('pointerout', () => {
        view.setHovered(false)
        this.events.emit('tokenHover', { token: null })
      })
      this.tokens.set(key, view)
      this.tokenLayer.addChild(view.root)
    }
    for (const [key, view] of this.tokens) {
      if (seen.has(key)) continue
      if (this.walk?.view === view) this.stopWalk()
      view.destroy()
      this.tokens.delete(key)
    }

    // When toggling from Single Crest -> Following Group, gently fan companions out around the leader
    if (this.lastPartyMode === 'crest' && partyMode === 'group' && this.data.mine && followers.length > 0) {
      const leaderView = this.tokens.get(this.data.mine)
      if (leaderView) {
        const fanned = this.fanPositionsAround(leaderView.at, followers.length)
        const positions: Record<string, Point> = {}
        followers.forEach((fKey, idx) => {
          positions[fKey] = fanned[idx]
        })
        this.events.emit('partyFollow', { positions })
      }
    }
    this.lastPartyMode = partyMode

    this.syncMarkers()
    this.drawAimOverlay()
  }

  private drawAimOverlay(): void {
    this.aimOverlay.clear()
    const tileW = this.data.map.tile.w
    const tileFeet = this.data.tileFeet ?? 5

    if (this.data.aiming && (this.data.aimRange ?? 0) > 0) {
      const casterKey = this.data.activeActorId || this.data.mine
      const casterView = casterKey ? this.tokens.get(casterKey) : undefined
      if (casterView) {
        const pxRadius = ((this.data.aimRange ?? 0) / Math.max(1, tileFeet)) * tileW
        this.aimOverlay
          .circle(casterView.at.x, casterView.at.y, pxRadius)
          .fill({ color: this.engine.theme.secondary, alpha: 0.04 })
          .stroke({ width: 1.5, color: this.engine.theme.secondary, alpha: 0.55 })
      }
    }

    if (this.data.aiming && this.data.splashCenter && (this.data.splashRadius ?? 0) > 0) {
      const splashPx = ((this.data.splashRadius ?? 0) / Math.max(1, tileFeet)) * tileW
      this.aimOverlay
        .circle(this.data.splashCenter.x, this.data.splashCenter.y, splashPx)
        .fill({ color: this.engine.theme.alert, alpha: 0.1 })
        .stroke({ width: 2, color: this.engine.theme.alert, alpha: 0.75 })
    }

    const highlighted = this.data.highlightedTargetIds
    if (highlighted?.length) {
      const ringRadius = Math.max(22, tileW * 0.9)
      for (const id of new Set(highlighted)) {
        const view = this.tokens.get(id)
        if (!view) continue
        this.aimOverlay
          .circle(view.at.x, view.at.y, ringRadius)
          .fill({ color: this.engine.theme.accent, alpha: 0.12 })
          .stroke({ width: 2.5, color: this.engine.theme.accent, alpha: 0.9 })
      }
    }
  }

  focusEncounter(points: Point[], minZoom = 1.5, maxZoom = 2.4): void {
    if (points.length === 0 || !this.engine) return
    const screen = this.engine.app.screen
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of points) {
      if (p.x < minX) minX = p.x
      if (p.y < minY) minY = p.y
      if (p.x > maxX) maxX = p.x
      if (p.y > maxY) maxY = p.y
    }
    const tileW = this.data.map.tile.w
    const tileH = this.data.map.tile.h
    const padX = tileW * 3.5
    const padY = tileH * 3.5
    const width = Math.max(tileW * 4, maxX - minX + padX * 2)
    const height = Math.max(tileH * 4, maxY - minY + padY * 2)
    const midX = (minX + maxX) / 2
    const midY = (minY + maxY) / 2

    const calcZoom = Math.min(screen.width / width, screen.height / height) * 0.85
    const zoom = Math.min(maxZoom, Math.max(minZoom, calcZoom))
    this.engine.camera.set(
      {
        zoom,
        x: screen.width / 2 - midX * zoom,
        y: screen.height / 2 - midY * zoom
      },
      true
    )
  }

  centerOn(point: Point, zoom?: number): void {
    if (!this.engine) return
    if (zoom !== undefined) {
      const screen = this.engine.app.screen
      this.engine.camera.set(
        {
          zoom,
          x: screen.width / 2 - point.x * zoom,
          y: screen.height / 2 - point.y * zoom
        },
        true
      )
    } else {
      this.engine.camera.centerOn(point, true)
    }
  }

  /** Where the camera looks (map pixels) and its zoom; null before the stage is up. */
  lookingAt(): { at: Point; zoom: number } | null {
    if (!this.engine) return null
    const cam = this.engine.camera.current
    const screen = this.engine.app.screen
    return { at: { x: (screen.width / 2 - cam.x) / cam.zoom, y: (screen.height / 2 - cam.y) / cam.zoom }, zoom: cam.zoom }
  }

  resetCamera(): void {
    if (!this.engine) return
    const mine = this.data.mine ? this.tokens.get(this.data.mine) : undefined
    if (mine) {
      this.engine.camera.centerOn(mine.at, true)
    } else {
      this.engine.camera.fit(true)
    }
  }

  private syncMarkers(): void {
    const standing = new Set(this.data.tokens.map((t) => t.visitor.sheet))
    const wanted = new Map<string, MapToken>()
    for (const [place, visitors] of Object.entries(this.data.markers)) {
      const at = this.data.entrances[place]
      if (!at) continue
      const list = visitors.filter((v) => !standing.has(v.sheet))
      list.forEach((visitor, i) => {
        const gHp = recordHealth(visitor.game, this.data.catalog)
        wanted.set(`${place}/${visitor.sheet}`, { visitor: asToken(visitor, visitor.sheet, 'sheet', gHp ? { cur: gHp.cur, max: gHp.max } : undefined), at: { x: at.x + (i - (list.length - 1) / 2) * (MARKER_SIDE + MARKER_GAP), y: at.y } })
      })
    }
    for (const [key, token] of wanted) {
      const known = this.markers.get(key)
      if (known) {
        known.update(token)
        continue
      }
      const view = new TokenView(this.engine, token, { base: 0, smallest: MARKER_SIDE, label: false, border: this.engine.theme.cyan })
      this.markers.set(key, view)
      this.tokenLayer.addChild(view.root)
    }
    for (const [key, view] of this.markers) {
      if (wanted.has(key)) continue
      view.destroy()
      this.markers.delete(key)
    }
  }

  update(dt: number): void {
    const going = this.walk
    if (!going) return
    const at = going.walk.step(dt)
    const steps = going.walk.distance / this.data.map.tile.w
    going.view.walkTo(at, steps)

    // Record leader footsteps & walk companions smoothly along the trail in Group mode
    const lastPt = this.leaderTrail[this.leaderTrail.length - 1]
    if (!lastPt || Math.hypot(at.x - lastPt.x, at.y - lastPt.y) >= 4) {
      this.leaderTrail.push({ x: at.x, y: at.y })
      if (this.leaderTrail.length > 260) this.leaderTrail.shift()
    }
    const partyMode = this.data.partyTravelMode ?? 'crest'
    const followers = this.followerKeys()
    if (partyMode === 'group' && followers.length > 0) {
      const spacing = Math.max(32, this.data.map.tile.w * 1.1)
      followers.forEach((fKey, idx) => {
        const fv = this.tokens.get(fKey)
        if (!fv) return
        const pt = this.sampleTrail(spacing * (idx + 1), fv.at)
        fv.walkTo(pt, steps + (idx + 1) * 0.35)
      })
    }

    this.follow(at)
    const now = this.zonesAt(at)
    for (const t of this.live()) {
      if (t.fires === 'enter' && now.has(t.id) && !this.inside.has(t.id)) this.events.emit('trigger', { id: t.id, sheet: going.view.key })
      else if (t.fires === 'exit' && !now.has(t.id) && this.inside.has(t.id)) this.events.emit('trigger', { id: t.id, sheet: going.view.key })
    }
    this.inside = now
    this.crossGround(going.view.key, at)
    this.engine.invalidate()
    if (!going.walk.done) return
    const callback = going.onArrive
    const end = { x: Math.round(at.x), y: Math.round(at.y) }
    const followPositions: Record<string, Point> = {}
    if (followers.length > 0) {
      const fanned = this.fanPositionsAround(end, followers.length)
      followers.forEach((fKey, idx) => {
        if (partyMode === 'crest') {
          followPositions[fKey] = end
        } else {
          const fv = this.tokens.get(fKey)
          const settled = fv ? { x: Math.round(fv.at.x), y: Math.round(fv.at.y) } : fanned[idx]
          followPositions[fKey] = settled
        }
      })
    }
    this.stopWalk()
    this.events.emit('arrive', { sheet: going.view.key, seconds: going.seconds, at: end, place: null, feet: (going.walk.distance / this.data.map.tile.w) * (this.data.tileFeet ?? 5) })
    if (followers.length > 0) {
      this.events.emit('partyFollow', { positions: followPositions })
    }
    callback?.()
  }

  active(): boolean {
    return Boolean(this.walk)
  }

  visualActive(): boolean {
    return Boolean(this.walk)
  }

  render(): void {
    const cam = this.engine.camera.current
    const moved = !this.lastCamera || Math.abs(this.lastCamera.x - cam.x) > 1e-4 || Math.abs(this.lastCamera.y - cam.y) > 1e-4 || Math.abs(this.lastCamera.zoom - cam.zoom) > 1e-6
    if (moved) {
      this.lastCamera = cam
      this.events.emit('camera', cam)
    }
    const zoom = this.engine.camera.zoom
    const zooming = zoom !== this.zoom
    if (zooming) {
      this.zoom = zoom
      this.mapView?.zoomed(zoom)
      this.marker?.layout(zoom)
    }
    if (moved || this.shownMap !== this.mapView) {
      // Only the map's chunks on screen (and one around them) are read, painted and held, and only their region edges drawn.
      const screen = this.engine.app.screen
      const area = { x: -cam.x / cam.zoom, y: -cam.y / cam.zoom, w: screen.width / cam.zoom, h: screen.height / cam.zoom }
      this.lastArea = area
      this.mapView?.show(area)
      this.regionEdges?.show(area)
      this.insideViews?.look(this.data.insides ?? [], area, cam.zoom)
      this.shownMap = this.mapView
      this.readChunks(this.mapView, area)
    }
    const views = [...this.tokens.values(), ...this.markers.values()]
    for (const view of views) view.layout(zoom)
    if (!redrawTokens(views, zooming)) this.engine.invalidate()
  }

  exit(): void {
    this.gone = true
    this.clock = null
    this.walk = null
    this.engine.input.blank = {}
    this.marker?.destroy()
    this.aimOverlay.destroy()
    for (const t of this.tokens.values()) t.destroy()
    for (const m of this.markers.values()) m.destroy()
    this.tokens.clear()
    this.markers.clear()
    this.label?.destroy()
    this.triggerAreas?.destroy()
    this.regionEdges?.destroy()
    this.regionEdges = null
    this.insideViews?.destroy()
    this.insideViews = null
    this.leavingView?.destroy()
    this.leavingView = null
    this.mapView?.destroy()
    this.mapView = null
    this.events.clear()
  }
}
