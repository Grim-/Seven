import { useEffect, useMemo, useRef, useState } from 'react'
import type { MapSpace, PlaceVisitor } from '@shared/maps'
import type { HeldMap } from '@shared/mapLayers'
import type { Point } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import type { TriggerDef } from '@shared/game/triggers'
import { getFactionStance, type StoredFaction } from '@shared/game/factions'
import type { GameSave } from '@shared/game/save'
import type { MenuEvent } from '../ui'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import type { MapObjectHandlers } from '../maps/mapObjects'
import type { MapToken, TokenHandlers } from '../maps/TokenLayer'
import { GameCanvas } from '../../game/react/GameCanvas'
import { useLatest } from '../../game/react/useLatest'
import { ExploreScene, type ExploreData } from '../../game/explore/ExploreScene'
import type { InsideChunks } from '../../game/explore/PlaceInsideViews'
import type { InsideSpot, PlaceInside } from '@shared/game/placeInsides'
import type { ClockView } from '../../game/explore/WorldClock'
import type { View } from '../../game/engine/Camera'
import type { SteeredCamera } from '../space/ViewCamera'
import { passTime, restLong, restShort } from '../play/time'
import { useGameCatalog } from '../game/useGameCatalog'
import { describeObject, describePlace, describeToken, ThingHoverCard, type ThingCard } from '../play/describe'

export interface ClockControls {
  pass: (seconds: number, source: string) => void
  shortRest: (hitDice: Record<string, number>) => void
  longRest: () => void
}

export interface StageNavigation {
  /** Walks the player there; `onNoWay` hears when no route reaches it. */
  walkTo: (target: Point, onArrive?: () => void, onNoWay?: () => void) => boolean
  /** Whether the player could stand at a point (its chunk read first). */
  canStand: (point: Point) => Promise<boolean>
  smartApproach: (target: Point, onReach: () => void, reachDistance?: number) => boolean
  stopWalk: () => void
  centerOn?: (point: Point, zoom?: number) => void
  focusEncounter?: (points: Point[], minZoom?: number, maxZoom?: number) => void
  resetCamera?: () => void
  /** Where the camera looks (map pixels) and its zoom; null before the stage is up. */
  lookingAt?: () => { at: Point; zoom: number } | null
  /** The stage's camera, to watch and steer (the overview map). */
  camera?: SteeredCamera
}

interface Props {
  world: string
  /** The space played: the map layer the party is in (or one looked at), at its own 0,0. */
  map: MapSpace
  /** The map's chunks, read as they come into use. */
  held: HeldMap
  /** Which region owns each cell, drawn on the stage as soft edges. */
  cellRegions?: Readonly<Record<string, string>>
  /** The region the player is in. */
  hereRegion?: string | null
  entrances: Record<string, Point>
  placeObjects: Record<string, string>
  places: Record<string, WorldEntity>
  here: Record<string, PlaceVisitor[]>
  place: string
  tokens: MapToken[]
  mine: string | null
  onPlace: (key: string | null) => void
  onBlankMenu: (e: MenuEvent, at: Point) => void
  tokenHandlers: TokenHandlers
  objects: MapObjectHandlers & Required<Pick<MapObjectHandlers, 'piecesOf'>>
  save: GameSave | null
  triggers: TriggerDef[]
  onTrigger: (trigger: TriggerDef, sheet: string) => void
  /** Someone walked off one collision patch onto another (types left and entered, '' for none). */
  onGround?: (sheet: string, left: string, entered: string) => void
  onTime?: (view: ClockView | null) => void
  onClock?: (controls: ClockControls | null) => void
  planWalk?: ExploreData['planWalk']
  onWalked?: (sheet: string, feet: number, seconds?: number) => void
  onNavigation?: (nav: StageNavigation | null) => void
  onTarget?: (target: { sheet: string | null; token?: string; objectId?: string; at: Point; label: string }) => boolean
  onTokenHover?: (token: MapToken | null) => void
  onCamera?: (camera: View) => void
  /** Whether the map in view is drawn yet, as that changes (false until its chunks on screen are read and painted). */
  onShown?: (shown: boolean) => void
  aiming?: boolean
  aimRange?: number
  splashCenter?: Point | null
  splashRadius?: number
  highlightedTargetIds?: readonly string[]
  activeActorId?: string | null
  partyIds?: readonly string[]
  partyTravelMode?: 'crest' | 'group'
  cameraFollow?: boolean
  chunkRing?: number
  walkSpeedMultiplier?: number
  onPartyFollow?: (positions: Record<string, Point>) => void
  /** The maps inside places entered from here, drawn over their entrances when zoomed in. */
  insides?: readonly PlaceInside[]
  /** A spot on one of those maps was clicked. */
  onInside?: (spot: InsideSpot) => void
  className?: string
}

export function PlayStage({
  world,
  save,
  triggers,
  onTrigger,
  onGround,
  map,
  held,
  cellRegions,
  hereRegion,
  entrances, placeObjects,
  places,
  here,
  place,
  tokens,
  mine,
  onPlace,
  onBlankMenu,
  tokenHandlers,
  objects,
  onTime,
  onClock,
  onWalked,
  onNavigation,
  onTarget,
  onTokenHover,
  onCamera,
  onShown,
  aiming = false,
  aimRange = 0,
  splashCenter = null,
  splashRadius = 0,
  highlightedTargetIds,
  activeActorId = null,
  partyIds,
  partyTravelMode = 'crest',
  cameraFollow = false,
  chunkRing,
  planWalk,
  walkSpeedMultiplier = 1,
  onPartyFollow,
  insides,
  onInside,
  className
}: Props) {
  const catalog = useGameCatalog()
  const insideChunks = useMemo<InsideChunks>(
    () => (outline) => (want) => engine('worlds.mapChunks', { id: world, map: outline.use.map, want }),
    [world]
  )
  const factions: StoredFaction[] =
    useLive(() => engine('factions.list', { world, layer: 'play' }), ['factions.changed', 'saves.changed'], [world]) ?? []
  const timeDef = catalog ? (catalog.time(save?.clockId ?? '') ?? catalog.times()[0] ?? null) : null
  const stances = useMemo(() => {
    const playerFaction = tokens.find((t) => mine && t.visitor.sheet === mine)?.visitor.faction
    return new Map(factions.map((f) => [f.id, playerFaction ? getFactionStance(factions, f.id, playerFaction) : f.defaultStance] as const))
  }, [factions, tokens, mine])
  const data = useMemo<ExploreData>(
    () => ({
      map,
      held,
      cellRegions,
      hereRegion,
      entrances,
      tokens,
      markers: here,
      mine,
      catalog,
      save: save ? { id: save.id, clockId: save.clockId, clock: save.clock, longRestAt: save.longRestAt ?? null } : null,
      triggers,
      used: save?.used ?? [],
      thingFlags: save?.thingFlags ?? {},
      tileFeet: timeDef?.tileFeet ?? 5,
      aiming,
      aimRange,
      splashCenter,
      splashRadius,
      highlightedTargetIds,
      activeActorId,
      stances,
      voyages: save?.voyages,
      partyIds,
      partyTravelMode,
      cameraFollow,
      chunkRing,
      planWalk,
      walkSpeedMultiplier,
      insides,
      insideChunks
    }),
    [
      insides,
      insideChunks,
      map,
      held,
      cellRegions,
      hereRegion,
      entrances,
      tokens,
      here,
      mine,
      catalog,
      save?.id,
      save?.clockId,
      save?.clock,
      save?.longRestAt,
      triggers,
      save?.used,
      save?.thingFlags,
      timeDef?.tileFeet,
      aiming,
      aimRange,
      splashCenter,
      splashRadius,
      highlightedTargetIds,
      activeActorId,
      stances,
      save?.voyages,
      partyIds,
      partyTravelMode,
      cameraFollow,
      chunkRing,
      planWalk,
      walkSpeedMultiplier
    ]
  )
  const [overCard, setOverCard] = useState<ThingCard | null>(null)
  const overOn = useRef<unknown>(null)
  const showOver = (thing: unknown, card: () => ThingCard | null): void => {
    if (overOn.current === thing) return
    overOn.current = thing
    setOverCard(card())
  }
  const hideCards = (): void => {
    overOn.current = null
    setOverCard(null)
  }
  const latest = useLatest({
    data,
    places, placeObjects,
    catalog,
    world,
    onTrigger,
    onGround,
    onPlace,
    onBlankMenu,
    tokenHandlers,
    objects,
    onTime,
    onClock,
    onWalked,
    onNavigation,
    onTarget,
    onTokenHover,
    onCamera,
    onShown,
    onPartyFollow,
    onInside
  })
  const scene = useRef<ExploreScene | null>(null)

  useEffect(() => {
    scene.current?.setData(data)
  }, [data])

  return (
    <>
    <GameCanvas
      place={place}
      className={className}
      onReady={(engine, view) => {
        const s = new ExploreScene(latest.current.data, view)
        const on = s.events
        on.on('place', ({ key, hit }) => {
          if (latest.current.onTarget?.({ sheet: null, at: hit.world, label: 'there' })) return
          latest.current.onPlace(key)
        })
        on.on('blankMenu', ({ hit }) => {
          hideCards()
          latest.current.onBlankMenu(hit.native, hit.world)
        })
        on.on('token', ({ token, hit }) => {
          if (latest.current.onTarget?.({ sheet: token.visitor.sheet, token: token.visitor.token, at: token.at, label: token.visitor.name })) return
          latest.current.tokenHandlers.onPick?.(token, hit.native)
        })
        on.on('tokenHover', ({ token }) => {
          latest.current.onTokenHover?.(token)
          showOver(token, () => {
            const { data, catalog } = latest.current
            const player = data.tokens.find(t => t.visitor.sheet === data.mine)
            return token ? describeToken(token, catalog, player) : null
          })
        })
        on.on('objectHover', ({ object }) => showOver(object, () => {
          if (!object) return null
          const key = latest.current.placeObjects[object.id]
          return key ? describePlace(latest.current.places, key) : describeObject(object, latest.current.objects.piecesOf(object))
        }))
        on.on('tokenMenu', ({ token, hit }) => {
          hideCards()
          latest.current.tokenHandlers.onMenu?.(token, hit.native)
        })
        on.on('tokenMove', ({ sheet, at }) => latest.current.tokenHandlers.onMove?.(sheet, at))
        on.on('partyFollow', ({ positions }) => latest.current.onPartyFollow?.(positions))
        on.on('arrive', ({ sheet, at, place, feet, seconds }) => {
          latest.current.tokenHandlers.onMove?.(sheet, at)
          latest.current.onWalked?.(sheet, feet, seconds)
          latest.current.onPlace(place)
        })
        on.on('object', ({ object, hit }) => latest.current.onTarget?.({ sheet: null, objectId: object.id, at: hit.world, label: object.name }) || latest.current.objects.onPick?.(object, hit.native))
        on.on('inside', ({ spot }) => latest.current.onInside?.(spot))
        on.on('objectMenu', ({ object, hit }) => {
          hideCards()
          latest.current.objects.onMenu?.(object, hit.native)
        })
        on.on('time', (view) => latest.current.onTime?.(view))
        on.on('camera', (cam) => latest.current.onCamera?.(cam))
        on.on('shown', (shown) => latest.current.onShown?.(shown))
        on.on('trigger', ({ id, sheet }) => {
          const found = latest.current.data.triggers.find((t) => t.id === id)
          if (found) latest.current.onTrigger(found, sheet)
        })
        on.on('ground', ({ sheet, left, entered }) => latest.current.onGround?.(sheet, left, entered))
        engine.scenes.replace(s)
        scene.current = s
        latest.current.onClock?.({
          pass: (seconds, source) => {
            const save = latest.current.data.save
            if (save) passTime(save.id, latest.current.data.tokens, seconds, source)
          },
          shortRest: (hitDice) => {
            const save = latest.current.data.save
            if (save) restShort(save.id, latest.current.data.tokens, hitDice)
          },
          longRest: () => {
            const save = latest.current.data.save
            if (save) restLong(save.id, latest.current.data.tokens)
          }
        })
        latest.current.onNavigation?.({
          walkTo: (t, cb, noWay) => s.walkTo(t, cb, noWay),
          canStand: (p) => s.canStand(p),
          smartApproach: (t, cb, d) => s.smartApproach(t, cb, d),
          stopWalk: () => s.stopWalk(),
          centerOn: (pt, zoom) => s.centerOn(pt, zoom),
          focusEncounter: (points, minZoom, maxZoom) => s.focusEncounter(points, minZoom, maxZoom),
          resetCamera: () => s.resetCamera(),
          lookingAt: () => s.lookingAt(),
          camera: engine.camera
        })
        return () => {
          latest.current.onClock?.(null)
          latest.current.onNavigation?.(null)
          scene.current = null
          hideCards()
          engine.scenes.clear()
        }
      }}
    />
      <ThingHoverCard card={overCard} />
    </>
  )
}
