import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { STANCE_BADGE, type FactionStance } from '@shared/game/factions'
import type { GameSave } from '@shared/game/save'
import { Container, Graphics } from 'pixi.js'
import { asToken, isBeingMapObject, mapArea, type MapData, type ObjectLayerData, type PlaceVisitor } from '@shared/maps'
import { formHas, shapeBounds, smallestAt, type Point } from '@shared/shapes'
import type { TriggerDef } from '@shared/game/triggers'
import { buildNavGrid, findPath, type NavGrid } from '@shared/game/nav'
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
import { TokenView, type TokenBar } from './TokenView'
import { MoveMarker } from './MoveMarker'
import { Walk } from './Walk'
import { WorldClock, type ClockView } from './WorldClock'

export interface ExploreData {
  map: MapData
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
  planWalk?: (start: Point, path: Point[]) => number | null
  walkSpeedMultiplier?: number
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
  object: { object: ObjectLayerData; hit: PointerHit }
  objectMenu: { object: ObjectLayerData; hit: PointerHit }
  objectHover: { object: ObjectLayerData | null }
  blankMenu: { hit: PointerHit }
  camera: View
}

const TOKEN_SMALLEST = 40
const MARKER_SIDE = 20
const MARKER_GAP = 4
const WALK_TILES_PER_SECOND = 4
const FOLLOW_EDGE = 0.25
const NIGHT_DARKNESS = 0.55
const NIGHT_COLOUR = '#05070f'

const MIN_VISIBLE_OVERLAP = 48

function isViewVisible(view: View, area: { w: number; h: number }, screen: { width: number; height: number }): boolean {
  if (!(view.zoom > 0) || area.w <= 0 || area.h <= 0 || screen.width <= 0 || screen.height <= 0) return false
  const overlapX = Math.min(screen.width, view.x + area.w * view.zoom) - Math.max(0, view.x)
  const overlapY = Math.min(screen.height, view.y + area.h * view.zoom) - Math.max(0, view.y)
  return overlapX >= Math.min(MIN_VISIBLE_OVERLAP, area.w * view.zoom) && overlapY >= Math.min(MIN_VISIBLE_OVERLAP, area.h * view.zoom)
}

export class ExploreScene implements Scene {
  readonly root = new Container()
  readonly events = new EventBus<ExploreEvents>()
  private engine!: GameEngine
  private mapView: MapView | null = null
  private tokenLayer = new Container()
  private tokens = new Map<string, TokenView>()
  private markers = new Map<string, TokenView>()
  private label: PlaceLabel | null = null
  private zoom = 0
  private lastCamera: View | null = null
  private gone = false
  private nav: NavGrid | null = null
  private navFor: MapData | null = null
  private navFlags = ''
  private walk: { seconds?: number; view: TokenView; walk: Walk; onArrive?: () => void } | null = null
  private marker: MoveMarker | null = null
  private clock: WorldClock | null = null
  private clockFor = ''
  private night = new Graphics()
  private aimOverlay = new Graphics()
  private triggerAreas: PlaceAreas | null = null
  private inside = new Set<string>()
  private leaderTrail: Point[] = []
  private lastPartyMode: 'crest' | 'group' | null = null

  constructor(
    private data: ExploreData,
    private start: View | null
  ) {}

  enter(engine: GameEngine): void {
    this.engine = engine
    const area = mapArea(this.data.map)
    engine.camera.setArea(area)
    if (this.start && isViewVisible(this.start, area, engine.app.screen)) engine.camera.set(this.start)
    else engine.camera.fit(false)
    this.marker = new MoveMarker(engine)
    this.triggerAreas = new PlaceAreas(engine, 'purple')
    this.aimOverlay.eventMode = 'none'
    this.night.eventMode = 'none'
    this.root.addChild(this.triggerAreas.root, this.aimOverlay, this.marker.root, this.tokenLayer, this.night)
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
    const redraw = data.map !== this.data.map
    this.data = data
    if (!this.engine) return
    if (redraw) this.drawMap(false)
    this.sync()
    this.engine.invalidate()
  }

  private drawMap(fade: boolean): void {
    const engine = this.engine
    if (!engine) return
    const map = this.data.map
    void MapView.load(map, engine.assets, (target, object) => {
      if (isBeingMapObject(object)) {
        target.visible = false
        return
      }
      engine.input.bind(target, {
        tap: (hit) => {
          this.events.emit('object', { object, hit })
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
      if (this.gone || this.data.map !== map) return view.destroy()
      this.mapView?.destroy()
      this.mapView = view
      this.root.addChildAt(view.root, 0)
      if (fade) {
        view.root.alpha = 0
        engine.tweens.to(view.root, { alpha: 1 }, 0.4)
      }
      this.zoom = 0
      engine.invalidate()
    })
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
    const area = mapArea(this.data.map)
    const dark = this.clock ? (1 - this.clock.daylight) * NIGHT_DARKNESS : 0
    this.night.clear()
    if (dark > 0.01) this.night.rect(0, 0, area.w, area.h).fill({ color: NIGHT_COLOUR, alpha: dark })
    this.engine?.invalidate()
  }

  private grid(): NavGrid {
    const map = this.data.map
    const key = JSON.stringify(this.data.thingFlags ?? {})
    if (!this.nav || this.navFor !== map || this.navFlags !== key) {
      this.nav = buildNavGrid(map, this.data.thingFlags ?? {})
      this.navFor = map
      this.navFlags = key
    }
    return this.nav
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

  walkTo(target: Point, onArrive?: () => void): boolean {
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
    this.inside = this.zonesAt(view.at)
    const path = findPath(this.grid(), view.at, target)
    if (!path) {
      this.marker?.show(target, false)
      this.engine?.invalidate()
      return true
    }
    const seconds = this.data.planWalk?.(view.at, path)
    if (seconds === null) {
      this.marker?.show(target, false)
      this.engine?.invalidate()
      return true
    }
    const speedMult = Math.max(0.2, Math.min(2.5, this.data.walkSpeedMultiplier ?? 1))
    this.walk = { seconds, view, walk: new Walk(view.at, path, WALK_TILES_PER_SECOND * speedMult * this.data.map.tile.w), onArrive }
    this.marker?.show(this.walk.walk.end, true)
    this.engine?.invalidate()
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

    const grid = this.grid()
    const cell = grid.cellOf(target)
    const openCell = grid.nearestOpen(cell[0], cell[1])
    const dest = openCell ? grid.centre(openCell[0], openCell[1]) : target
    const rawPath = findPath(grid, view.at, dest)
    if (!rawPath) {
      this.marker?.show(target, false)
      this.engine?.invalidate()
      return true
    }
    const path = this.trimPathToStop(view.at, rawPath, target, stopDist)
    if (path.length === 0) {
      onReach()
      return true
    }
    this.inside = this.zonesAt(view.at)
    const seconds = this.data.planWalk?.(view.at, path)
    if (seconds === null) {
      this.marker?.show(target, false)
      this.engine?.invalidate()
      return true
    }
    const speedMult = Math.max(0.2, Math.min(2.5, this.data.walkSpeedMultiplier ?? 1))
    this.walk = {
      seconds, view,
      walk: new Walk(view.at, path, WALK_TILES_PER_SECOND * speedMult * this.data.map.tile.w),
      onArrive: onReach
    }
    this.marker?.show(this.walk.walk.end, true)
    this.engine?.invalidate()
    return true
  }

  stopWalk(): void {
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
    const seen = new Set<string>()
    for (const token of this.data.tokens) {
      const key = token.visitor.token || token.visitor.sheet
      const isMine = Boolean(token.visitor.sheet && token.visitor.sheet === this.data.mine)
      const foldedInCrest = partyMode === 'crest' && followerSet.has(key)
      const visible = !foldedInCrest && (!token.visitor.hidden || isMine)
      seen.add(key)
      const border = this.tokenLook(token.visitor)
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
        known.setBorder(border)
        known.setBars(this.barsOf(entity))
        known.setGlyphs(glyphs)
        known.setPartySize(isMine && partyMode === 'crest' ? activePartyCount : 1)
        known.root.visible = visible
        known.root.alpha = token.visitor.hidden ? 0.45 : 1
        known.update(token)
        continue
      }
      const view = new TokenView(this.engine, token, { base, smallest: TOKEN_SMALLEST, label: true, border })
      view.root.visible = visible
      view.root.alpha = token.visitor.hidden ? 0.45 : 1
      view.setBars(this.barsOf(entity))
      view.setGlyphs(glyphs)
      view.setPartySize(isMine && partyMode === 'crest' ? activePartyCount : 1)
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
      view.root.on('pointerover', () => this.events.emit('tokenHover', { token: view.token }))
      view.root.on('pointerout', () => this.events.emit('tokenHover', { token: null }))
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
    const tileW = this.data.map.tile.w || 32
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
    const tileW = this.data.map.tile.w || 32
    const tileH = this.data.map.tile.h || 32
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
    if (!this.lastCamera || Math.abs(this.lastCamera.x - cam.x) > 1e-4 || Math.abs(this.lastCamera.y - cam.y) > 1e-4 || Math.abs(this.lastCamera.zoom - cam.zoom) > 1e-6) {
      this.lastCamera = cam
      this.events.emit('camera', cam)
    }
    const zoom = this.engine.camera.zoom
    if (zoom !== this.zoom) {
      this.zoom = zoom
      this.mapView?.zoomed(zoom)
      this.marker?.layout(zoom)
    }
    for (const t of this.tokens.values()) t.layout(zoom)
    for (const m of this.markers.values()) m.layout(zoom)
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
    this.mapView?.destroy()
    this.mapView = null
    this.events.clear()
  }
}
