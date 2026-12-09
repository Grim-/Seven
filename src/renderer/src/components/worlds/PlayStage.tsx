import { useEffect, useMemo, useRef, useState } from 'react'
import type { MapData, PlaceVisitor } from '@shared/maps'
import type { Point, ShapeForm } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import type { TriggerDef } from '@shared/game/triggers'
import { getFactionStance, type StoredFaction } from '@shared/game/factions'
import type { GameSave } from '@shared/game/save'
import type { MenuEvent } from '../ui'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { placeName } from '../maps/placeShapes'
import type { MapObjectHandlers } from '../maps/mapObjects'
import type { MapToken, TokenHandlers } from '../maps/TokenLayer'
import { GameCanvas } from '../../game/react/GameCanvas'
import { useLatest } from '../../game/react/useLatest'
import { ExploreScene, type ExploreData } from '../../game/explore/ExploreScene'
import type { ClockView } from '../../game/explore/WorldClock'
import type { View } from '../../game/engine/Camera'
import { passTime, restLong, restShort } from '../play/time'
import { useGameCatalog } from '../game/useGameCatalog'
import { describeObject, describePlace, describeToken, ThingHoverCard, type ThingCard } from '../play/describe'

export interface ClockControls {
  pass: (seconds: number, source: string) => void
  shortRest: (hitDice: Record<string, number>) => void
  longRest: () => void
}

export interface StageNavigation {
  walkTo: (target: Point, onArrive?: () => void) => boolean
  smartApproach: (target: Point, onReach: () => void, reachDistance?: number) => boolean
  stopWalk: () => void
  centerOn?: (point: Point, zoom?: number) => void
  focusEncounter?: (points: Point[], minZoom?: number, maxZoom?: number) => void
  resetCamera?: () => void
}

interface Props {
  world: string
  map: MapData
  shapes: Record<string, ShapeForm>
  places: Record<string, WorldEntity>
  here: Record<string, PlaceVisitor[]>
  place: string
  tokens: MapToken[]
  mine: string | null
  selected: string | null
  onPlace: (key: string | null) => void
  onBlankMenu: (e: MenuEvent, at: Point) => void
  tokenHandlers: TokenHandlers
  objects: MapObjectHandlers
  save: GameSave | null
  triggers: TriggerDef[]
  onTrigger: (trigger: TriggerDef, sheet: string) => void
  onTime?: (view: ClockView | null) => void
  onClock?: (controls: ClockControls | null) => void
  onWalked?: (sheet: string, feet: number) => void
  onNavigation?: (nav: StageNavigation | null) => void
  onTarget?: (target: { sheet: string | null; token?: string; objectId?: string; at: Point; label: string }) => boolean
  onTokenHover?: (token: MapToken | null) => void
  onCamera?: (camera: View) => void
  aiming?: boolean
  aimRange?: number
  splashCenter?: Point | null
  splashRadius?: number
  highlightedTargetIds?: readonly string[]
  activeActorId?: string | null
  partyIds?: readonly string[]
  partyTravelMode?: 'crest' | 'group'
  cameraFollow?: boolean
  walkSpeedMultiplier?: number
  onPartyFollow?: (positions: Record<string, Point>) => void
  className?: string
}

export function PlayStage({
  world,
  save,
  triggers,
  onTrigger,
  map,
  shapes,
  places,
  here,
  place,
  tokens,
  mine,
  selected,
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
  aiming = false,
  aimRange = 0,
  splashCenter = null,
  splashRadius = 0,
  highlightedTargetIds,
  activeActorId = null,
  partyIds,
  partyTravelMode = 'crest',
  cameraFollow = false,
  walkSpeedMultiplier = 1,
  onPartyFollow,
  className
}: Props) {
  const catalog = useGameCatalog()
  const factions: StoredFaction[] =
    useLive(() => engine('factions.list', { world, layer: 'play' }), ['factions.changed', 'saves.changed'], [world]) ?? []
  const names = useMemo(() => Object.fromEntries(Object.keys(shapes).map((k) => [k, placeName(places, k)])), [shapes, places])
  const timeDef = catalog ? (catalog.time(save?.clockId ?? '') ?? catalog.times()[0] ?? null) : null
  const hostileFactions = useMemo(() => {
    const playerFaction = tokens.find((t) => mine && t.visitor.sheet === mine)?.visitor.faction || ''
    if (!playerFaction) {
      return new Set(factions.filter((f) => f.defaultStance === 'hostile').map((f) => f.id))
    }
    return new Set(factions.filter((f) => getFactionStance(factions, f.id, playerFaction) === 'hostile').map((f) => f.id))
  }, [factions, tokens, mine])
  const data = useMemo<ExploreData>(
    () => ({
      map,
      shapes,
      names,
      tokens,
      markers: here,
      mine,
      selected,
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
      hostileFactions,
      partyIds,
      partyTravelMode,
      cameraFollow,
      walkSpeedMultiplier
    }),
    [
      map,
      shapes,
      names,
      tokens,
      here,
      mine,
      selected,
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
      hostileFactions,
      partyIds,
      partyTravelMode,
      cameraFollow,
      walkSpeedMultiplier
    ]
  )
  const [overCard, setOverCard] = useState<ThingCard | null>(null)
  const [placeCard, setPlaceCard] = useState<ThingCard | null>(null)
  const overOn = useRef<unknown>(null)
  const showOver = (thing: unknown, card: () => ThingCard | null): void => {
    if (overOn.current === thing) return
    overOn.current = thing
    setOverCard(card())
  }
  const hideCards = (): void => {
    overOn.current = null
    setOverCard(null)
    setPlaceCard(null)
  }
  const latest = useLatest({
    data,
    places,
    catalog,
    world,
    onTrigger,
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
    onPartyFollow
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
          showOver(token, () => (token ? describeToken(token, latest.current.catalog) : null))
        })
        on.on('objectHover', ({ object }) => showOver(object, () => (object ? describeObject(object) : null)))
        on.on('placeHover', ({ key }) => setPlaceCard(key ? describePlace(latest.current.places, key) : null))
        on.on('tokenMenu', ({ token, hit }) => {
          hideCards()
          latest.current.tokenHandlers.onMenu?.(token, hit.native)
        })
        on.on('tokenMove', ({ sheet, at }) => latest.current.tokenHandlers.onMove?.(sheet, at))
        on.on('partyFollow', ({ positions }) => latest.current.onPartyFollow?.(positions))
        on.on('arrive', ({ sheet, at, place, feet }) => {
          latest.current.tokenHandlers.onMove?.(sheet, at)
          latest.current.onWalked?.(sheet, feet)
          latest.current.onPlace(place)
        })
        on.on('object', ({ object, hit }) => latest.current.onTarget?.({ sheet: null, objectId: object.id, at: hit.world, label: object.name }) || latest.current.objects.onPick?.(object, hit.native))
        on.on('objectMenu', ({ object, hit }) => {
          hideCards()
          latest.current.objects.onMenu?.(object, hit.native)
        })
        on.on('time', (view) => latest.current.onTime?.(view))
        on.on('camera', (cam) => latest.current.onCamera?.(cam))
        on.on('trigger', ({ id, sheet }) => {
          const found = latest.current.data.triggers.find((t) => t.id === id)
          if (found) latest.current.onTrigger(found, sheet)
        })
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
          walkTo: (t, cb) => s.walkTo(t, cb),
          smartApproach: (t, cb, d) => s.smartApproach(t, cb, d),
          stopWalk: () => s.stopWalk(),
          centerOn: (pt, zoom) => s.centerOn(pt, zoom),
          focusEncounter: (points, minZoom, maxZoom) => s.focusEncounter(points, minZoom, maxZoom),
          resetCamera: () => s.resetCamera()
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
      <ThingHoverCard card={overCard ?? placeCard} />
    </>
  )
}
