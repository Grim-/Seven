import { interactionPoint } from '@shared/game/components/InteractionPoint'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { placeInPlay, visitOf, wayBack, whereIs } from '@shared/game/crossing'
import type { Events } from '@shared/protocol'
import { isLogicBoard } from '@shared/game/storyboards'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { writeMapRef } from '@shared/mapGen/mapRef'
import { enterLabel, exteriorPlace, parentOf, type PlaceDoor } from '@shared/game/geography'
import { placeInsides, type InsideSpot } from '@shared/game/placeInsides'
import { beingTalk } from '../play/beingTokens'
import { mapStateKey } from '@shared/game/interior'
import { atmosphereAt } from '@shared/game/mapWeather'
import { useState, useEffect, useMemo, useRef } from 'react'
import { DoorOpen, Eye, Footprints, MessageSquarePlus, Swords, UserPlus } from 'lucide-react'
import { readPlaceStage } from '@shared/stageSet'
import { planTravel, usableAbilities } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { resolveZoneStack } from '@shared/game/zones'
import { entranceSpot, findLayer, firstLayerImage, mapObjects, placeContext, placeSpot, mapInPlay, mapUseInPlay, objectCenter, placePath, type MapData, type ObjectLayerData, type PlaceVisitor, type WorldMapUse } from '@shared/maps'
import { showName } from '@shared/ids'
import { placedKey } from '@shared/effects'
import { worldLink } from '@shared/text'
import { tokenPoint, type MapToken } from '../maps/TokenLayer'
import type { EffectTargetRef } from '@shared/effects'
import { ActionBar, Button, EmptyState, Eyebrow, Modal, ShellTabs, openMenu, type MenuItem } from '../ui'
import { SlateContainer } from '../entries/EntrySlate'
import { Markdown } from '../chat/Markdown'
import { EntryPicker } from '../library/EntryPicker'
import { bringHere } from '../play/bringHere'
import { engine, on } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { useKindEntries } from '../../views/data/useKindEntries'
import { startChatItems } from '../../views/data/entryMenu'
import { useEscapeLayer } from '../../lib/escape'
import { PlayStage, type ClockControls, type StageNavigation } from './PlayStage'
import { MapLayerSwitcher } from '../maps/MapLayerSwitcher'
import { peekViewPlace, setViewPlace } from '../../lib/viewPlace'
import type { Point } from '@shared/shapes'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import type { ClockView } from '../../game/explore/WorldClock'
import type { View } from '../../game/engine/Camera'
import { GameScreens } from '../play/screens'
import { BattleView } from '../play/battle/BattleView'
import { exploreScene } from '../play/scenes/exploreScene'
import type { PlayAim, PlayHud } from '../play/scenes/PlayScene'
import { TargetingConfirmBar } from '../play/targeting/TargetingConfirmBar'
import { resolveSplashIdsOnMap, useTargeting } from '../play/targeting/targetingStore'
import { useLatest } from '../../game/react/useLatest'
import { useCurrentSave } from '../play/useSaves'
import { entityInPlay, piecesInPlay } from '@shared/game/piecesInPlay'
import { useTriggerPlay } from '../play/triggers/useTriggerPlay'
import { ANY_STATE, useKeyActions } from '../../store/keybinds'
import { useGameplaySettings } from '../play/settings/gameplaySettingsStore'
import { PLAY_CANCEL_KEY } from '../play/playKeybinds'
import { gameScreenKey } from '../play/screens/registry'
import { showPlayRun } from '../play/storyboard/runPlayStoryboard'
import { playViewEvents, useWorldViewHost } from '../play/viewActs'
import { CharacterRow } from '../maps/CharacterRow'
import { useGameCatalog } from '../game/useGameCatalog'
import { placeName } from '../maps/placeShapes'
import { useHeldMap, useHeldView, useWorldMapOutlines } from '../maps/useMap'
import { tileUnder, type HeldMap, type WorldMapOutline } from '@shared/mapLayers'
import { usePresenceData } from '../maps/usePresence'
import { WorldMapLoad } from '../maps/WorldMapView'
import { objectHandlers } from '../maps/objectActions'
import { useMapTokens } from '../maps/useMapTokens'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { toast } from '../../store/toasts'
import { useRegionRecords, type PlaceData } from '../maps/usePlaceRecords'
import { clearPlayAudio, setPlayAmbience, setPlayMusic } from '../../store/audio'
import { sourcedEffectId } from '@shared/visualEffects'
import { triggerStageEffect, VisualEffectsLayer } from '../backdrop/VisualEffectsLayer'
import { useVoyageBeats } from '../play/hud/useVoyageBeats'
import { RegionBanner } from '../play/hud/RegionBanner'
import { StageOverview } from '../play/hud/StageOverview'
import { useWorldPlayer } from '../play/useWorldPlayer'
import { PlaceStoryboardsSection } from './PlaceStoryboardsSection'
import { sceneLink, worldWhere } from '../play/playStore'
import { CardHand } from '../cards/CardHand'
import { playCard } from '../cards/playCard'
import { cardForms } from '../cards/cardForms'
import { useDeckInUse } from '../cards/useDeckInUse'
import { useDialogue } from '../play/dialogue/dialogueStore'
import { useGameState } from '../play/state/gameStateStore'
import { usePlayMode } from '../play/state/playModeStore'
import { RestModal } from '../play/hud/RestModal'
import { LorePlateModal } from '../play/hud/LorePlateModal'
import { LootModal } from '../play/hud/LootModal'
import { PlayerChatOverlay } from '../play/hud/PlayerChatOverlay'
import { PlaceSceneView } from '../play/PlaceSceneView'
import { StoryboardRunner } from '../play/StoryboardRunner'
import { routeStoryboardResult } from '../play/storyboard/handoffRoutes'
import { sendParleyToChat } from '../play/parleyBridge'
import { CommandTableView } from '../play/CommandTableView'
import { ShopView } from '../play/ShopView'
import { PlayDebugMenu } from '../play/hud/PlayDebugMenu'
import { MetaNarrativeView } from '../play/MetaNarrativeView'
import { openMetaScene } from '../worldEvents/useMetaScene'
import { isWaiting, useWorldEvents } from '../worldEvents/useWorldEvents'

const CHARACTER_SCREEN_KEY = gameScreenKey('character')

const agentsOf = (here: PlaceVisitor[]) => here.flatMap((v) => (v.agent ? [v.agent] : []))

function PlayCard({
  world,
  placeKey,
  data,
  player,
  onEnter,
  onClose
}: {
  world: string
  placeKey: string
  data: PlaceData
  player: string | null
  onEnter: () => void
  onClose: () => void
}) {
  const [expanded, setExpanded] = useState(true)
  const { places, here } = data
  const place = places[placeKey] ?? {}
  const now = typeof place.Now === 'string' ? place.Now : ''
  const there = here[placeKey] ?? []
  const breadcrumb = placePath(places, placeKey).map((k) => placeName(places, k)).join(' › ')
  const actions: MenuItem[] = [
    { label: `Enter ${placeName(places, placeKey)}`, icon: <DoorOpen className="h-4 w-4 text-ok" />, onSelect: onEnter },
    { label: 'Continue here', icon: <MessageSquarePlus />, children: startChatItems(sceneLink(worldLink(world, 'place', placeKey), player) ?? '', agentsOf(there)) }
  ]
  return (
    <SlateContainer
      title={placeName(places, placeKey)}
      tag="PLACE"
      subtitle={breadcrumb}
      expanded={expanded}
      onToggleExpand={() => setExpanded((v) => !v)}
      onRemove={onClose}
      className="pointer-events-auto absolute right-3 top-3 z-20 flex max-h-[calc(100%-24px)] w-[340px] flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {now ? <Markdown text={now} className="border border-secondary-ink/25 bg-secondary-ink/[0.04] px-2.5 py-1.5 text-[13px] leading-relaxed text-ink/90" /> : <span className="text-[12px] text-faint">Nothing is happening here.</span>}
        {there.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <Eyebrow>Who is here</Eyebrow>
            {there.map((v) => (
              <CharacterRow key={v.sheet} visitor={v} />
            ))}
          </div>
        )}
        <PlaceStoryboardsSection
          world={world}
          placeKey={placeKey}
          placeName={placeName(places, placeKey)}
          mode="play"
          player={player}
        />
      </div>
      <ActionBar items={actions} className="shrink-0 border-t border-line/40 p-2.5" />
    </SlateContainer>
  )
}

function PlayMap({ world, map, held, use, uses, outlines, data, player, at, onGo, embedded = false, inspectMe = 0 }: { world: string; map: MapData; held: HeldMap; use: WorldMapUse; uses: WorldMapUse[]; outlines: WorldMapOutline[]; data: PlaceData; player: string | null; at: string | null; onGo: (map: string) => void; embedded?: boolean; inspectMe?: number }) {
  /** The map with the cells of the chunks held now: changes as chunks are read, so regions read from `held` are worked out again. */
  const cellMap = useHeldView(held) ?? map
  const [looking, setLooking] = useState<string | null>(at)
  const [who, setWho] = useState<string | null>(null)
  const [time, setTime] = useState<ClockView | null>(null)
  const [stageShown, setStageShown] = useState(false)
  const [clock, setClock] = useState<ClockControls | null>(null)
  const [nav, setNav] = useState<StageNavigation | null>(null)
  const [screen, setScreen] = useState<string | null>(null)
  const [screenSheet, setScreenSheet] = useState<string | null>(null)

  useEffect(() => {
    if (!inspectMe || !player) return
    setScreenSheet(player)
    setScreen('character')
  }, [inspectMe, player])
  const [aim, setAim] = useState<{ uid: string; label: string } | null>(null)
  const [camera, setCamera] = useState<View | null>(null)
  const [showPickPlayer, setShowPickPlayer] = useState(false)
  const catalog = useGameCatalog()
  const save = useCurrentSave(world)
  const [deckWalk, setDeckWalk] = useState(0)
  /** The place whose inside the party plays in on this map, or none. */
  const inside = useMemo(() => (save ? placeInPlay(save, map.id) : null), [save, map.id])
  const instance = mapStateKey(save, map.id)
  const layers = save?.mapLayers?.[instance]
  const flagState = JSON.stringify([instance, save?.flags ?? {}, save?.thingFlags ?? {}])
  const live = useMemo(() => mapUseInPlay(use, save?.flags ?? {}), [use, flagState])
  // Drawn from the instance in play (its triggers those whose layer is on), hiding every entrance the use has that is off or elsewhere.
  const shownMap = useMemo(() => mapInPlay(placeContext({ ...use, instance: live.instance }, data.places, inside, save?.flags ?? {}),
    live, save?.flags ?? {}, id => save?.thingFlags[placedKey({ map: instance, id })] ?? {}, layers),
    [use, data.places, inside, layers, live, flagState])
  const placeObjects = useMemo(() => Object.fromEntries(Object.entries(live.entrances ?? {}).filter(([key]) =>
    parentOf(data.places, key) === inside).map(([key, entry]) => [entry.object, key])), [live, inside, data.places])
  const entrances = useMemo(() => Object.fromEntries(Object.values(placeObjects).flatMap(key => {
    const point = placeSpot(live, key)
    if (point) return [[key, point] as const]
    const entry = live.entrances?.[key]
    if (!entry || !findLayer(live.instance.layers, entry.object)) return []
    return [[key, entranceSpot(live.instance, entry)] as const]
  })), [live, placeObjects])
  // The party plays in the space its leader stands in (the first, before they stand anywhere); the switcher only looks at another.
  // (`PlayMap` is only shown for a map with a map layer.)
  const spaceIds = useMemo(() => mapSpaces(shownMap).map((s) => s.id), [shownMap.layers])
  const inMap = (id: string | null | undefined): id is string => Boolean(id && spaceIds.includes(id))
  const leaderSpace = player ? live.stand[player]?.layer : undefined
  const partySpace = inMap(leaderSpace) ? leaderSpace : spaceIds[0]
  const [lookedSpace, setLookedSpace] = useState<string | null>(null)
  useEffect(() => setLookedSpace(null), [partySpace])
  const spaceId = inMap(lookedSpace) ? lookedSpace : partySpace
  const space = useMemo(() => mapSpace(shownMap, spaceId), [shownMap, spaceId])
  // Only the entrances of places in the space shown are on the stage.
  const spaceEntrances = useMemo(() => Object.fromEntries(Object.entries(entrances).flatMap(([key, spot]) => (spot.layer === spaceId ? [[key, spot.at] as const] : []))), [entrances, spaceId])

  const timeDef = catalog ? (catalog.time(save?.clockId ?? '') ?? catalog.times()[0] ?? null) : null
  const roundSeconds = timeDef?.roundSeconds ?? 0
  const tileFeet = timeDef?.tileFeet ?? 5
  const battle = useGameState((s) => s.battle)
  const partyTravelMode = useGameplaySettings((s) => s.settings.partyTravelMode)
  const cameraFollow = useGameplaySettings((s) => s.settings.cameraFollow)
  const chunkRing = useGameplaySettings((s) => s.settings.chunkRing)
  const sheets = useKindEntries('sheet')

  // Stands the player's character where arrivals do while they aren't on any map yet; looking at another map leaves them where they are
  useEffect(() => {
    if (!player || !world || !map || !sheets || !save || save.interior || !mapSpaces(map).length) return
    if (!sheets.some((s) => s.id === player)) return
    if (!use.stand[player] && !whereIs(save, player)) {
      void engine('saves.standAtArrival', { id: save.id, map: use.map, token: player }).catch(failed('Could not auto-place player token'))
    }
  }, [player, world, map, use, sheets, save?.id, save?.interior, save?.stand])

  // Wake real creature spawners for this map & save on enter
  useEffect(() => {
    if (!world || !map.id || !save?.id) return
    void engine('worlds.wakeSpawners', { world, map: map.id, entering: true }).catch(failed('Could not wake map spawners'))
  }, [world, map.id, save?.id, instance])

  const pickPlace = (key: string | null) => {
    setWho(null)
    setLooking(key)
  }

  const pickWhoRef = useRef<(id: string) => void>(() => undefined)

  const movement = useRef<Promise<void> | null>(null)
  const latestStand = useRef(use.stand)
  useEffect(() => { latestStand.current = use.stand }, [use.stand])
  const savePositions = (next: WorldMapUse) => {
    latestStand.current = next.stand
    const pending = engine('worlds.saveStand', { id: world, map: next.map, stand: next.stand })
    movement.current = pending
    void pending.catch(failed('Could not save movement'))
  }
  const people = useMapTokens({
    gameSave: save,
    catalog,
    world,
    use,
    space: spaceId,
    places: data.places,
    player,
    editing: false,
    onSelect: (sheet) => pickWhoRef.current(sheet),
    save: savePositions,
    onWalk: nav ? (t) => nav.walkTo(t) : undefined,
    onApproach: nav ? (t, cb) => nav.smartApproach(t, cb) : undefined
  })

  const allTokens = people.tokens.filter((t) => !(t.visitor.token in use.stand) || t.visitor.token in live.stand)
  const latestTokens = useLatest(allTokens)
  const tokensSig = allTokens
    .map((t) => `${t.visitor.sheet}:${t.visitor.token}:${t.at.x},${t.at.y}:${t.visitor.hp?.cur ?? ''}/${t.visitor.hp?.max ?? ''}:${JSON.stringify(t.visitor.game ?? null)}`)
    .join('|')
  const targeting = useTargeting((s) => s.session)
  const pickTarget = useTargeting((s) => s.pickTarget)
  const setHoveredTarget = useTargeting((s) => s.setHovered)
  const popLastTarget = useTargeting((s) => s.popLast)
  const cancelTargeting = useTargeting((s) => s.cancel)

  useEffect(() => {
    useGameState.getState().syncFromSave({
      world,
      map: map.id,
      tileWidth: map.tile.w,
      tileFeet,
      record: save?.battle ?? null,
      tokens: latestTokens.current,
      tokensSig,
      catalog,
      timeDef
    })
  }, [world, map.id, map.tile.w, tileFeet, save?.battle, tokensSig, catalog, timeDef, latestTokens])

  const actor =
    allTokens.find((t) => t.visitor.sheet === (screenSheet ?? player) && t.visitor.game) ??
    allTokens.find((t) => t.visitor.source !== 'creature' && t.visitor.game) ??
    allTokens.find((t) => t.visitor.sheet === (screenSheet ?? player)) ??
    null

  const aimRange = useMemo(() => {
    if (targeting) return targeting.range
    if (!aim || !actor?.visitor.game || !catalog) return 0
    const found = usableAbilities(GameEntity.fromRecord(actor.visitor.game, catalog)).find((a) => a.uid === aim.uid || a.id === aim.uid)
    return found ? found.reach() : 0
  }, [targeting, aim, actor?.visitor.game, catalog])

  const tokenKeyOf = (t: MapToken) => t.visitor.token || t.visitor.sheet
  const refOf = (picked: { sheet: string | null; token?: string; objectId?: string }): EffectTargetRef | null =>
    picked.sheet ? { sheet: picked.sheet } : picked.token ? { creature: picked.token } : picked.objectId ? { placed: { map: map.id, id: picked.objectId } } : null

  const castExploreTargets = (abilityUid: string, abilityLabel: string, targetIds: string[]) => {
    if (!actor?.visitor.sheet) return
    const refs: EffectTargetRef[] = []
    let primaryAt: { x: number; y: number } | null = null
    for (const id of targetIds) {
      const tok = allTokens.find((t) => tokenKeyOf(t) === id || t.visitor.sheet === id)
      if (!tok) continue
      if (!primaryAt) primaryAt = tok.at
      const ref = refOf({ sheet: tok.visitor.sheet, token: tok.visitor.token })
      if (ref) refs.push(ref)
    }
    if (!refs.length) return
    const feet = primaryAt ? (Math.hypot(primaryAt.x - actor.at.x, primaryAt.y - actor.at.y) / Math.max(1, map.tile.w)) * tileFeet : 0
    void engine('game.useAbility', {
      sheet: actor.visitor.sheet,
      ability: abilityUid,
      target: refs[0],
      targets: refs,
      world,
      at: primaryAt,
      distance: Math.round(feet)
    })
      .then((said) => toast.info(abilityLabel, said))
      .catch(failed(`Could not use ${abilityLabel}`))
  }

  const exploreSplashPreview = useMemo(() => {
    if (!targeting) return { splashCenter: null as { x: number; y: number } | null, splashRadius: 0, previewIds: [] as string[] }
    const candidates = allTokens.map((t) => ({ id: tokenKeyOf(t), at: t.at }))
    if (targeting.spec.mode === 'cleave' && targeting.hoveredId) {
      const hovered = allTokens.find((t) => tokenKeyOf(t) === targeting.hoveredId)
      if (!hovered) return { splashCenter: null, splashRadius: 0, previewIds: [] }
      const ids = resolveSplashIdsOnMap(candidates, tokenKeyOf(hovered), targeting.spec.areaRadius, map.tile.w, tileFeet)
      return { splashCenter: hovered.at, splashRadius: targeting.spec.areaRadius, previewIds: ids }
    }
    if (targeting.spec.mode === 'group' && actor) {
      const ids = allTokens
        .filter((t) => {
          const isMine = t.visitor.sheet === actor.visitor.sheet
          if (targeting.spec.side === 'enemy' && isMine) return false
          const dist = (Math.hypot(t.at.x - actor.at.x, t.at.y - actor.at.y) / Math.max(1, map.tile.w)) * tileFeet
          return targeting.range <= 0 || dist <= targeting.range
        })
        .map(tokenKeyOf)
      return { splashCenter: null, splashRadius: 0, previewIds: ids }
    }
    return { splashCenter: null, splashRadius: 0, previewIds: targeting.selectedIds }
  }, [targeting, allTokens, map.tile.w, tileFeet, actor])

  const highlightedTargetIds = useMemo(() => {
    if (!targeting) return []
    return [...new Set([...targeting.selectedIds, ...exploreSplashPreview.previewIds])]
  }, [targeting, exploreSplashPreview.previewIds])

  const castAt = (aimed: PlayAim, user: MapToken, picked: { sheet: string | null; token?: string; objectId?: string; at: { x: number; y: number }; label: string }) => {
    if (!user.visitor.sheet) return
    const feet = (Math.hypot(picked.at.x - user.at.x, picked.at.y - user.at.y) / Math.max(1, map.tile.w)) * tileFeet
    const ref = refOf(picked)
    void engine('game.useAbility', {
      sheet: user.visitor.sheet,
      ability: aimed.uid,
      target: ref,
      targets: ref ? [ref] : undefined,
      world,
      at: picked.at,
      distance: Math.round(feet)
    })
      .then((said) => toast.info(aimed.label, said))
      .catch(failed(`Could not use ${aimed.label}`))
  }

  const isSelfToken = (t: MapToken | undefined | null) => Boolean(player && t && t.visitor.sheet === player)

  const handleExploreTargetingClick = (picked: { sheet: string | null; token?: string; at: { x: number; y: number }; label: string }): boolean => {
    if (!targeting) return false
    const tok = allTokens.find((t) => (picked.token && t.visitor.token === picked.token) || (picked.sheet && t.visitor.sheet === picked.sheet))
    if (!tok) return true
    const id = tokenKeyOf(tok)
    if (targeting.spec.mode === 'multi') {
      pickTarget(id)
      return true
    }
    if (targeting.spec.mode === 'cleave') {
      const candidates = allTokens.map((t) => ({ id: tokenKeyOf(t), at: t.at }))
      const ids = resolveSplashIdsOnMap(candidates, id, targeting.spec.areaRadius, map.tile.w, tileFeet)
      castExploreTargets(targeting.abilityUid, targeting.abilityLabel, ids.length ? ids : [id])
      cancelTargeting()
      return true
    }
    if (targeting.spec.mode === 'group') {
      const ids = exploreSplashPreview.previewIds.length ? exploreSplashPreview.previewIds : [id]
      castExploreTargets(targeting.abilityUid, targeting.abilityLabel, ids)
      cancelTargeting()
      return true
    }
    castExploreTargets(targeting.abilityUid, targeting.abilityLabel, [id])
    cancelTargeting()
    return true
  }

  const pickWho = (id: string) => {
    const picked = allTokens.find((t) => t.visitor.token === id || t.visitor.sheet === id)
    if (targeting && picked) {
      handleExploreTargetingClick({ sheet: picked.visitor.sheet, token: picked.visitor.token, at: picked.at, label: picked.visitor.name })
      return
    }
    if (aim && actor && picked) {
      castAt(aim, actor, { sheet: picked.visitor.sheet, token: picked.visitor.token, at: picked.at, label: picked.visitor.name })
      setAim(null)
      return
    }
    // Never select the player's own character as an interaction/combat target
    if ((player && id === player) || isSelfToken(picked)) {
      if (who !== null) {
        setWho(null)
        useDialogue.getState().closeDialogue()
      }
      return
    }
    // Clicking the already-selected target unselects it
    const alreadySelected =
      who !== null &&
      (who === id || (picked ? who === picked.visitor.token || (Boolean(picked.visitor.sheet) && who === picked.visitor.sheet) : false))
    if (alreadySelected) {
      setWho(null)
      useDialogue.getState().closeDialogue()
      return
    }
    setLooking(null)
    setWho(id)
  }
  pickWhoRef.current = pickWho

  const triggers = useTriggerPlay({ world, map: space, use, save, catalog, tokens: allTokens })
  useWorldViewHost({ world, triggers: space.triggers ?? [], activate: triggers.activate, player, onOpenScreen: setScreen, map: space, save, catalog, tokens: allTokens, stand: triggers.stand })
  const shown = looking && data.places[looking] ? looking : null
  const token =
    who && who !== player
      ? (allTokens.find((t) => (t.visitor.token === who || t.visitor.sheet === who) && t.visitor.sheet !== player) ?? null)
      : null
  const deck = useDeckInUse(player ? { character: player } : null)
  const where = worldWhere(at ? worldLink(world, 'place', at) : null, at ? agentsOf(data.here[at] ?? []) : [], world, player)
  useEscapeLayer(shown !== null || token !== null, () => {
    pickPlace(null)
    useDialogue.getState().closeDialogue()
  })
  useEscapeLayer(aim !== null, () => setAim(null))
  const playMode = usePlayMode((s) => s.mode)
  const setExplore = usePlayMode((s) => s.setExplore)
  const enterPlace = usePlayMode((s) => s.enterPlace)
  const enterStoryboard = usePlayMode((s) => s.enterStoryboard)
  const restModal = usePlayMode((s) => s.restModal)
  const closeRestModal = usePlayMode((s) => s.closeRestModal)
  const lorePlate = usePlayMode((s) => s.lorePlate)
  const closeLorePlate = usePlayMode((s) => s.closeLorePlate)
  const lootModal = usePlayMode((s) => s.lootModal)
  const closeLootModal = usePlayMode((s) => s.closeLootModal)
  const eventBanner = usePlayMode((s) => s.eventBanner)
  const showEventBanner = usePlayMode((s) => s.showEventBanner)

  const handleNavigatePlace = async (nextPlaceKey: string, travelMinutes?: number, doorId?: string, leave = false, direct = false) => {
    try {
      if (doorId && !direct) await movement.current
      const res = await engine('worlds.navigatePlace', {
        world,
        placeKey: nextPlaceKey,
        doorId, leave,
        ...(direct ? { direct: true } : {}),
        ...(travelMinutes !== undefined ? { travelMinutes } : {})
      })
      if (res.message) toast.info(res.placeName, res.message)
      await playViewEvents(res.view, res.placeName, world)
      // Something has them wait: they stay where they are until it lets them on.
      if (res.mode !== 'held') arrived(res.mapId, res.placeKey)
    } catch (err) {
      failed('Could not enter place')(err)
    }
  }

  /** Shows where the party has come to: its map, else its scene. */
  const arrived = (mapId: string | null, placeKey: string | null) => {
    setLooking(null)
    if (mapId) {
      setExplore()
      onGo(mapId)
    } else if (placeKey) enterPlace(placeKey)
  }
  const partyIds = save?.party?.length ? save.party : player ? [player] : []
  const crossingEnded = useLatest(({ by, end }: Events['play.crossingEnded']) => {
    if (end.state === 'refused') return void toast.info(by, end.reason)
    if (end.people.some((p) => partyIds.includes(p.who))) arrived(end.map, end.place)
    void playViewEvents(end.outcome.view, by, world).catch(failed('Could not show what happened on the way'))
  })
  useEffect(() => on('play.crossingEnded', (ended) => {
    if (ended.world === world) crossingEnded.current(ended)
  }), [world])

  const target = (picked: { sheet: string | null; token?: string; objectId?: string; at: { x: number; y: number }; label: string }) => {
    if (targeting && picked.objectId && actor) {
      castAt({ uid: targeting.abilityUid, label: targeting.abilityLabel }, actor, picked)
      cancelTargeting()
      return true
    }
    if (targeting) return handleExploreTargetingClick(picked)
    if (!aim || !actor) return false
    castAt(aim, actor, picked)
    setAim(null)
    return true
  }
  const aimAbility = (aimed: PlayAim | null) => {
    if (aimed && actor && token && (token.visitor.token || token.visitor.sheet) !== (actor.visitor.token || actor.visitor.sheet)) {
      return castAt(aimed, actor, { sheet: token.visitor.sheet, token: token.visitor.token, at: token.at, label: token.visitor.name })
    }
    setAim(aimed)
  }

  // Fallback hotkey listener for character sheet when character uses standard sheet rather than game defs
  const fallbackSheet = catalog && allTokens.some((t) => t.visitor.game) ? null : (screenSheet ?? player)
  useKeyActions(
    [
      {
        id: CHARACTER_SCREEN_KEY,
        state: ANY_STATE,
        once: true,
        run: () => {
          setScreenSheet(fallbackSheet)
          setScreen('character')
        }
      }
    ],
    [],
    Boolean(fallbackSheet)
  )

  const regions = useRegionRecords(world)
  const activePlaceKey = inside ?? at
  const exteriorId = inside && save && player ? wayBack(save, player)[0]?.map : undefined
  const exteriorUse = uses.find(u => u.map === exteriorId)
  const outsideHeld = useHeldMap(world, exteriorId === map.id ? null : outlines.find(o => o.use.map === exteriorId))
  const exteriorHeld = exteriorId === map.id ? held : outsideHeld
  const exteriorView = useHeldView(exteriorHeld)
  const exteriorEntry = activePlaceKey && data.places[activePlaceKey] ? exteriorUse?.entrances?.[exteriorPlace(data.places, activePlaceKey)] : undefined
  useEffect(() => {
    // A place's region comes from the cell under its outermost entrance: that chunk of the outside map is kept read.
    const outline = exteriorHeld?.outline
    if (!exteriorHeld || !outline || !exteriorEntry || !findLayer(outline.layers, exteriorEntry.object)) return
    const spot = entranceSpot(outline, exteriorEntry)
    exteriorHeld.pin('entrance', [{ space: spot.layer, ...tileUnder(spot.at, outline.tile) }]).catch(noteFailure('play', 'Could not read the map outside'))
    return () => exteriorHeld.unpin('entrance')
  }, [exteriorHeld, exteriorEntry])
  const exterior = useMemo(() => {
    if (!exteriorUse || !exteriorHeld || !exteriorView || exteriorView.id !== exteriorId) return undefined
    const outside = { map: exteriorHeld, use: mapUseInPlay(exteriorUse, save?.flags ?? {}) }
    return () => outside
  }, [exteriorId, exteriorUse, exteriorHeld, exteriorView, flagState])
  /** Walks the player to a door's approach and goes in, or says why not. */
  const enterBy = (place: string, door: PlaceDoor, object: ObjectLayerData) => {
    const point = interactionPoint(objectCenter(object, space.layers), [door.approach], door.id)
    if (!nav) {
      toast.info('Entrance unavailable', 'The approach to ' + door.label + ' is blocked.')
      return
    }
    nav.canStand(point).then((open) => {
      if (!open) {
        toast.info('Entrance unavailable', 'The approach to ' + door.label + ' is blocked.')
        return
      }
      nav.walkTo(point, () => void handleNavigatePlace(place, undefined, door.id), () => toast.info('No way in', 'No route reaches ' + door.label + '.'))
    }).catch(failed('Could not check the way in'))
  }
  /** Walks the player up to a scene/portal Place's entrance object and enters the Place. */
  const enterScenePlace = (place: string, object: ObjectLayerData) => {
    const point = interactionPoint(objectCenter(object, space.layers), object.interactionPoints, 'approach')
    if (nav) nav.smartApproach(point, () => void handleNavigatePlace(place))
    else void handleNavigatePlace(place)
  }
  /** Enters a Place from UI controls (PlayCard / HUD pill): walks to its bound object on this map when present, else navigates directly. */
  const enterPlaceFromUi = (place: string) => {
    const entry = live.entrances?.[place]
    const object = entry ? mapObjects(space.layers).find((o) => o.id === entry.object) : undefined
    if (entry && object && parentOf(data.places, place) === inside) {
      pickPlace(null)
      if (entry.doors.length > 0) return enterBy(place, entry.doors[0], object)
      return enterScenePlace(place, object)
    }
    void handleNavigatePlace(place)
  }
  // The maps inside places entered from here, drawn over their entrances when zoomed in; a click on one goes in by its door.
  const enterable = useMemo(
    () => Object.fromEntries(Object.entries(live.entrances ?? {}).filter(([place]) => parentOf(data.places, place) === inside)),
    [live.entrances, data.places, inside]
  )
  const insides = useMemo(() => placeInsides(enterable, space.layers, outlines), [enterable, space.layers, outlines])
  const enterInside = (spot: InsideSpot) => {
    const object = mapObjects(space.layers).find((o) => o.id === spot.inside.object)
    if (object) enterBy(spot.inside.place, spot.inside.door, object)
  }
  const playerTokenNow = player ? (allTokens.find((t) => t.visitor.sheet === player) ?? null) : null
  // Where the player is: their token while their space is shown, else where they were last saved standing.
  const leaderStand = player ? live.stand[player] : undefined
  const playerSpot = playerTokenNow ? { layer: spaceId, at: playerTokenNow.at } : (leaderStand ?? null)
  const playerTile = playerSpot ? { space: playerSpot.layer, ...tileUnder(playerSpot.at, held.outline.tile) } : null
  // Each map layer keeps where the camera last looked at it, so going back to one goes back there.
  const layerCameraKey = (layer: string) => `play.camera.${world}.${map.id}.${layer}`
  /** Looks at another space (the party stays where it is), or back at the party's; the camera goes back to where it last was there. */
  const lookAtSpace = (to: string) => {
    if (to === spaceId) return
    const now = nav?.lookingAt?.()
    if (now) setViewPlace(layerCameraKey(spaceId), now)
    setLookedSpace(to === partySpace ? null : to)
  }
  // Once the stage shows another space (looked at, or the party went through a door), its camera goes back to where it last
  // looked there, else to the leader standing in it, else the whole space.
  const cameraSpace = useRef(spaceId)
  useEffect(() => {
    if (cameraSpace.current === spaceId || !nav) return
    cameraSpace.current = spaceId
    const back = peekViewPlace<{ at: Point; zoom: number } | null>(layerCameraKey(spaceId), null)
    if (back) return nav.centerOn?.(back.at, back.zoom)
    if (leaderStand?.layer === spaceId) return nav.centerOn?.(leaderStand.at)
    nav.resetCamera?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moves the camera once per space shown
  }, [spaceId, nav])
  useEffect(() => {
    // The player's region comes from the cell under them: that chunk is kept read wherever the view is.
    if (!playerTile) return
    held.pin('player', [playerTile]).catch(noteFailure('play', 'Could not read the map under the player'))
    return () => held.unpin('player')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the tile the player is on, not each new copy of it
  }, [held, playerTile?.space, playerTile?.column, playerTile?.row])
  const zoneStack = useMemo(
    () =>
      resolveZoneStack({
        spot: playerSpot,
        use: live,
        regions,
        places: data.places,
        map: held,
        placeKey: activePlaceKey, exterior
      }),
    [playerSpot?.layer, playerSpot?.at.x, playerSpot?.at.y, live, regions, data.places, cellMap, activePlaceKey, exterior]
  )
  const foundRegion = zoneStack.regionKey
  const findingSheets = save?.party?.length ? save.party : player ? [player] : []
  const findingSheetsKey = findingSheets.join('\n')
  useEffect(() => {
    if (!save?.id || !foundRegion || !findingSheets.length) return
    if (findingSheets.every((s) => save.characters[s]?.found?.includes(foundRegion) ?? true)) return
    engine('saves.findRegion', { id: save.id, sheets: findingSheets, region: foundRegion }).catch(noteFailure('play', 'Could not record a found region'))
  }, [save?.id, foundRegion, findingSheetsKey])
  const exploreStageRef = useRef<HTMLDivElement>(null)
  /** The weather set for the map (or the map inside it) on screen. */
  const mapAtmosphere = atmosphereAt(save, { map: map.id, layer: spaceId })
  const activeWeatherId = mapAtmosphere?.weather || zoneStack.atmosphere?.weather || null
  const activeMoodPreset = mapAtmosphere?.moodPreset || zoneStack.atmosphere?.moodPreset
  const activeMoodStrength = mapAtmosphere?.moodStrength ?? zoneStack.atmosphere?.moodStrength
  const activeZoneEffects = useMemo(
    () => [
      ...(zoneStack.atmosphere?.effects ?? []),
      ...(mapAtmosphere?.effects ?? [])
    ],
    [zoneStack.atmosphere?.effects, mapAtmosphere?.effects]
  )
  const playAtmosphere = useMemo(
    () => ({
      effects: activeZoneEffects,
      weather: activeWeatherId,
      moodPreset: activeMoodPreset ?? null,
      moodStrength: activeMoodStrength
    }),
    [activeZoneEffects, activeWeatherId, activeMoodPreset, activeMoodStrength]
  )
  const zoneMusicTrack =
    zoneStack.atmosphere?.musicTrack ||
    mapAtmosphere?.ambientTrack ||
    zoneStack.atmosphere?.ambientTrack ||
    null
  const zoneAmbienceTrack = zoneStack.atmosphere?.ambienceTrack || null
  useEffect(() => {
    setPlayMusic(zoneMusicTrack)
    setPlayAmbience(zoneAmbienceTrack)
    return () => clearPlayAudio()
  }, [zoneMusicTrack, zoneAmbienceTrack])

  // Live VFX bursts & Storyboard launches fired by Logic Boards
  useEffect(() => {
    const offVfx = on('play.vfx', (ev) => {
      if (ev.worldId !== world || ev.map !== map.id) return
      const id = ev.prefabId.startsWith('vfx:') ? ev.prefabId : sourcedEffectId('vfx', ev.prefabId)
      triggerStageEffect({ id, intensity: ev.intensity }, 'play')
    })
    const offView = on('play.view', (ev) => {
      if (ev.worldId === world) playViewEvents(ev.view, ev.title, world).catch(failed(`Could not show ${ev.title}`))
    })
    const offStory = on('play.storyboard', (ev) => {
      if (ev.worldId && ev.worldId !== world) return
      if (!ev.run) return enterStoryboard(ev.storyboardId)
      const title = ev.run.root.title
      showPlayRun(ev.run, { world, title, binding: { storyboardId: ev.storyboardId } }).catch(failed(`Could not show ${title}`))
    })
    const offShop = on('play.shop', (ev) => {
      if (ev.worldId && ev.worldId !== world) return
      usePlayMode.getState().enterShop({
        shopKey: ev.shopKey || 'shop_default',
        merchantSheet: null,
        title: ev.title || 'Merchant Shop',
        tableId: ev.tableId || '',
        buyRate: ev.buyRate || 1,
        sellRate: ev.sellRate || 0.6,
        returnTo: 'explore'
      })
    })
    const offRest = on('play.rest', (ev) => {
      if (ev.worldId && ev.worldId !== world) return
      usePlayMode.getState().openRestModal({
        label: ev.title || 'Sanctuary Hearthfire',
        allowShort: true,
        allowLong: ev.mode !== 'short',
        costGold: 0,
        setsRespawn: true,
        wellRestedBuff: '',
        safe: true,
        map: map.id,
        placeKey: activePlaceKey ?? null
      })
    })
    return () => {
      offVfx()
      offView()
      offStory()
      offShop()
      offRest()
    }
  }, [world, map.id, activePlaceKey, enterStoryboard])

  // Auto-trigger `new_save`, `enter_place`, `enter_region`, and `on_flag` Storyboards cleanly
  const storyboardsList = useLive(
    () => engine('storyboards.list', { world }).catch(() => []),
    'storyboards.changed',
    [world]
  ) ?? []
  // A once-only board is remembered the moment it starts, so a board that hands back into Play View
  // cannot re-trigger itself while its completion is still being written to the save.
  const voyagePending = useVoyageBeats(save, playMode.kind === 'explore' && !battle)
  const autoStarted = useRef<{ saveId: string | null; ids: Set<string> }>({ saveId: null, ids: new Set() })
  useEffect(() => {
    if (voyagePending || !save || (playMode.kind !== 'explore' && playMode.kind !== 'place') || battle || !storyboardsList.length) return
    if (autoStarted.current.saveId !== save.id) autoStarted.current = { saveId: save.id, ids: new Set() }
    const started = autoStarted.current.ids
    const done = new Set(save.completedStoryboards ?? [])
    const enteredPlaceKey = playMode.kind === 'place' ? playMode.placeKey : activePlaceKey
    const match = storyboardsList.find((sb) => {
      const isOnce = sb.trigger.on === 'new_save' || sb.trigger.once !== false
      if (isOnce && (done.has(sb.id) || started.has(sb.id))) return false
      if (sb.trigger.on === 'new_save') return true
      if (sb.trigger.on === 'enter_place' && sb.trigger.refId && sb.trigger.refId === enteredPlaceKey) return true
      if (sb.trigger.on === 'enter_region' && sb.trigger.refId && sb.trigger.refId === zoneStack.regionKey) return true
      if (sb.trigger.on === 'on_flag' && sb.trigger.refId && Boolean(save.flags?.[sb.trigger.refId])) return true
      return false
    })
    if (match) {
      started.add(match.id)
      if (isLogicBoard(match) || isTypedLogicGraph(match)) {
        void engine('logicBoards.runLive', {
          worldId: world,
          boardId: match.id,
          triggererId: player ?? undefined,
          activeMapRef: writeMapRef({ kind: 'world', world, map: map.id })
        })
          .then(() => {
            if (match.trigger.once !== false) {
              void engine('storyboards.markCompleted', { world, id: match.id }).catch(failed('Could not mark logic board completed'))
            }
          })
          .catch(failed(`Could not run logic board "${match.title}"`))
      } else {
        enterStoryboard(match.id)
      }
    }
  }, [voyagePending, save?.id, save?.completedStoryboards?.length, save?.flags, playMode.kind, battle, storyboardsList, activePlaceKey, zoneStack.regionKey, enterStoryboard])

  const activePlaceRec = activePlaceKey ? data.places[activePlaceKey] : null
  const activePlaceDescRaw =
    activePlaceRec?.Now ?? activePlaceRec?.Description ?? activePlaceRec?.description ?? activePlaceRec?.Summary
  const activePlaceDescription =
    typeof activePlaceDescRaw === 'string' && activePlaceDescRaw.trim() ? activePlaceDescRaw.trim() : null
  const activePlaceStageBackdrop = readPlaceStage(activePlaceRec)?.backdrop
  const activePlaceImgRaw =
    activePlaceStageBackdrop ??
    activePlaceRec?.Backdrop ??
    activePlaceRec?.backdrop ??
    activePlaceRec?.SceneImage ??
    activePlaceRec?.Image ??
    activePlaceRec?.image
  const activePlaceImage =
    typeof activePlaceImgRaw === 'string' && activePlaceImgRaw.trim() ? activePlaceImgRaw.trim() : null

  const calNow = time?.calendar ?? null
  const hourNow = calNow?.hour ?? 12
  const dayPhaseNow: 'dawn' | 'day' | 'dusk' | 'night' =
    hourNow >= 5 && hourNow < 8 ? 'dawn' : hourNow >= 8 && hourNow < 17 ? 'day' : hourNow >= 17 && hourNow < 21 ? 'dusk' : 'night'
  const clockLabelNow = calNow
    ? `Day ${calNow.day} · ${String(calNow.hour).padStart(2, '0')}:${String(calNow.minute).padStart(2, '0')}`
    : null

  const mapLayerBackdrop = firstLayerImage(space.layers)
  const stageBackdropImage = activePlaceImage ?? mapLayerBackdrop

  const exitPlace = inside && visitOf(save, player)?.place === inside ? () => void handleNavigatePlace(inside, 0, undefined, true) : undefined
  const hud: PlayHud = {
    deckWalk,
    exitInterior: save?.interior?.map === map.id && !save.voyages?.[save.interior.host]
      ? () => { void engine('containment.exit', { world }).catch(failed('Could not leave interior')) }
      : exitPlace,
    world,
    saveId: save?.id ?? null,
    mapId: map.id,
    stageShown,
    mapStocked: held.stocked,
    embedded,
    tokens: allTokens,
    camera,
    player,
    partyIds,
    who,
    setWho,
    pickWho,
    target: token,
    actor,
    catalog,
    screen,
    setScreen,
    screenSheet,
    setScreenSheet,
    nav,
    time,
    clock,
    aim,
    setAim: aimAbility,
    roundSeconds,
    tileWidth: map.tile.w,
    tileFeet,
    placeKey: activePlaceKey,
    placeName: activePlaceKey ? placeName(data.places, activePlaceKey) : null,
    placeDescription: activePlaceDescription,
    regionKey: zoneStack.regionKey,
    regionName: zoneStack.regionName,
    zoneSafe: Boolean(zoneStack.safety?.safeForRest),
    zoneSetsRespawn: zoneStack.safety?.setsRespawn ?? true,
    zoneWellRestedBuff: zoneStack.safety?.wellRestedBuff ?? '',
    onEnterPlace: enterPlaceFromUi,
    backdropImage: stageBackdropImage,
    dayPhase: dayPhaseNow,
    clockLabel: clockLabelNow,
    overview: <StageOverview held={held} space={space} camera={nav?.camera} />,
    placeCard: shown ? (
      <PlayCard
        world={world}
        placeKey={shown}
        data={data}
        player={player}
        onEnter={() => enterPlaceFromUi(shown)}
        onClose={() => pickPlace(null)}
      />
    ) : null,
    cardHand: deck ? <CardHand entries={deck.entries} buttons formsFor={(card) => cardForms(card, where)} onPlay={(card, form) => void playCard(card, deck.ref, where, form)} className="!absolute inset-x-0 bottom-0" /> : null
  }
  const latestHud = useLatest(hud)

  // Target interaction hotkeys (Explore mode only — BattleView owns combat hotkeys)
  const exploreTarget = !battle && token && token.visitor.sheet !== player ? token : null
  const notBeing = () => Boolean(exploreTarget && !exploreTarget.being)
  useKeyActions(
    exploreTarget
      ? [
          {
            id: PLAY_CANCEL_KEY,
            state: ANY_STATE,
            once: true,
            run: () => {
              setWho(null)
              useDialogue.getState().closeDialogue()
            }
          },
          {
            id: 'tactical.targetTalk',
            state: ANY_STATE,
            once: true,
            run: () => {
              const talk = () => {
                if (exploreTarget.being) void beingTalk(exploreTarget, latestHud.current.catalog)?.()
                else exploreScene.talk(exploreTarget)
              }
              if (nav) nav.smartApproach(tokenPoint(exploreTarget, 'talk'), talk)
              else talk()
            }
          },
          { id: 'tactical.targetApproach', state: ANY_STATE, once: true, run: () => nav?.smartApproach(tokenPoint(exploreTarget), () => undefined) },
          {
            id: CHARACTER_SCREEN_KEY,
            state: ANY_STATE,
            once: true,
            when: notBeing,
            run: () => {
              setScreenSheet(exploreTarget.visitor.sheet)
              setScreen('character')
            }
          },
          { id: 'tactical.targetAttack', state: ANY_STATE, once: true, when: notBeing, run: () => exploreScene.act(exploreTarget, latestHud.current) }
        ]
      : []
  )

  const combinedTokenHandlers = useMemo(
    () => ({
      mine: player,
      onPick: (t: MapToken) => {
        pickWhoRef.current(t.visitor.token)
      },
      onMenu: (t: MapToken, e: any) => {
        if (t.visitor.sheet.startsWith('spawner:')) {
          openMenu(e, t.visitor.name, [
            {
              label: 'Engage in Combat',
              icon: <Swords className="h-4 w-4 text-alert" />,
              onSelect: () => exploreScene.act(t, latestHud.current)
            },
            {
              label: `Talk to ${showName(t.visitor.name)}`,
              icon: <MessageSquarePlus className="h-4 w-4 text-secondary-ink" />,
              onSelect: () => {
                setWho(t.visitor.token)
                if (nav) nav.smartApproach(tokenPoint(t, 'talk'), () => exploreScene.talk(t))
                else exploreScene.talk(t)
              }
            },
            {
              label: 'Move towards creature',
              icon: <Footprints className="h-4 w-4" />,
              onSelect: () => {
                if (nav) nav.smartApproach(tokenPoint(t), () => undefined)
              }
            }
          ])
          return
        }
        people.handlers.onMenu?.(t, e)
      },
      onMove: people.handlers.onMove
    }),
    [player, allTokens, nav, people.handlers, pickWhoRef]
  )

  // Surface a subtle non-blocking banner whenever a dormant World Event newly activates during play
  const worldEventsList = useWorldEvents(world)
  const seenActiveEventsRef = useRef<Set<string> | null>(null)
  useEffect(() => {
    const activeNow = worldEventsList.filter(isWaiting)
    if (seenActiveEventsRef.current === null) {
      seenActiveEventsRef.current = new Set(activeNow.map((e) => e.id))
      return
    }
    const newlyActive = activeNow.find((e) => !seenActiveEventsRef.current!.has(e.id))
    for (const e of activeNow) seenActiveEventsRef.current.add(e.id)
    if (newlyActive) {
      showEventBanner({
        eventId: newlyActive.id,
        title: newlyActive.title,
        premise: newlyActive.premise,
        isAmbush: newlyActive.tags.some((t) => t.toLowerCase() === 'camp_ambush' || t.toLowerCase() === 'ambush')
      })
    }
  }, [worldEventsList, showEventBanner])

  // MODE SWITCH: Dedicated full-viewport Battle View (completely separate from Explore map)
  if (battle) {
    const placeRec = battle.placeKey ? data.places[battle.placeKey] : (at ? data.places[at] : null)
    const placeDescRaw = placeRec?.Now ?? placeRec?.Description ?? placeRec?.description ?? placeRec?.Summary
    const placeDescription = typeof placeDescRaw === 'string' && placeDescRaw.trim() ? placeDescRaw.trim() : null
    const cal = time?.calendar ?? null
    const hour = cal?.hour ?? 12
    const dayPhase = hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'dusk' : 'night'
    const clockLabel = cal
      ? `Day ${cal.day} · ${String(cal.hour).padStart(2, '0')}:${String(cal.minute).padStart(2, '0')}`
      : null
    const fallbackBackdropImage = firstLayerImage(space.layers)

    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <BattleView
          world={world}
          saveId={save?.id ?? null}
          save={save}
          mapId={map.id}
          embedded={embedded}
          battle={battle}
          tokens={allTokens}
          catalog={catalog}
          roundSeconds={roundSeconds}
          player={player}
          fallbackBackdropImage={fallbackBackdropImage}
          placeDescription={placeDescription}
          dayPhase={dayPhase}
          clockLabel={clockLabel}
          onGoMap={onGo}
        />
      </div>
    )
  }

  // MODE SWITCH: Dedicated full-viewport Meta-Narrative View (stays 100% inside Play View)
  if (playMode.kind === 'meta') {
    const pTok = player ? (allTokens.find((t) => t.visitor.sheet === player) ?? null) : null
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <MetaNarrativeView
          worldId={world}
          eventId={playMode.eventId}
          sessionId={playMode.sessionId}
          playerSheet={player}
          playerName={pTok?.visitor.name ?? player ?? null}
          playerGame={pTok?.visitor.game ?? null}
          catalog={catalog}
          atmosphere={playAtmosphere}
          onInspectSheet={(inspectedSheet) => {
            setScreenSheet(inspectedSheet)
            setScreen('character')
          }}
          onClose={setExplore}
        />
        {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
      </div>
    )
  }

  // MODE SWITCH: Earned Diegetic Command Table / War Room Stage (stays 100% inside Play View)
  if (playMode.kind === 'command_table' && player) {
    const pTok = allTokens.find((t) => t.visitor.sheet === player) ?? null
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <CommandTableView
          world={world}
          save={save}
          table={playMode.table}
          playerSheet={player}
          playerGame={pTok?.visitor.game ?? null}
          catalog={catalog}
          fallbackBackdropImage={stageBackdropImage}
          dayPhase={dayPhaseNow}
          clockLabel={clockLabelNow}
          onClose={() => {
            if (playMode.table.returnTo === 'place' && playMode.table.returnPlaceKey) {
              enterPlace(playMode.table.returnPlaceKey)
            } else {
              setExplore()
            }
          }}
        />
        {!embedded && (
          <PlayerChatOverlay
            worldId={world}
            saveId={save?.id ?? null}
            mapId={map.id}
            playerSheet={player}
            playerName={pTok?.visitor.name ?? player}
            playerImage={pTok?.visitor.image ?? null}
            partyIds={hud.partyIds}
            targetSheet={null}
            targetName={null}
            targetImage={null}
            tokens={allTokens}
            catalog={catalog}
            tileWidth={map.tile.w}
            tileFeet={tileFeet}
            placeKey={activePlaceKey}
            placeName={playMode.table.title}
            placeDescription={playMode.table.subtitle ?? null}
            backdropImage={playMode.table.backdropImage ?? stageBackdropImage}
            dayPhase={dayPhaseNow}
            clockLabel={clockLabelNow}
            hideLauncher
            onInspect={(inspectedSheet) => {
              setScreenSheet(inspectedSheet)
              setScreen('character')
            }}
          />
        )}
        {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
      </div>
    )
  }

  // MODE SWITCH: Dedicated full-viewport Storyboard & WOTR Story Scroll Runner (stays 100% inside Play View)
  if (playMode.kind === 'storyboard') {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <StoryboardRunner
          world={world}
          storyboardId={playMode.storyboardId}
          board={playMode.board ?? null}
          onSaveBoard={playMode.onSaveBoard}
          initialVars={playMode.initialVars ?? null}
          startNodeId={playMode.startNodeId ?? null}
          restart={Boolean(playMode.restart)}
          launchKey={playMode.launchKey}
          mode="stage"
          save={save}
          playerSheet={player}
          playerGame={playerTokenNow?.visitor.game ?? null}
          catalog={catalog}
          dayPhase={dayPhaseNow}
          run={playMode.run ?? null}
          onComplete={(result) => {
            routeStoryboardResult(result, {
              fallbackWorld: world,
              here: (done) => {
                if (done.handoffSendMode === 'open_only') return
                const directive = done.directive?.trim()
                if (!directive) return
                sendParleyToChat({
                  npcSheet: null,
                  npcName: done.title || 'World Narrator',
                  worldId: world,
                  saveId: save?.id ?? null,
                  playerSheet: player,
                  playerName: playerTokenNow?.visitor.name ?? player ?? 'Player',
                  placeKey: activePlaceKey,
                  said: directive,
                  effectLines: done.includeChronicle ? done.chronicle : undefined,
                  flags: save?.flags
                })
              }
            })
          }}
          onFinish={() => {
            // Only return to Explore if a handoff node (Shop, Dialogue, Meta, chained Storyboard) hasn't already transitioned Play mode.
            if (usePlayMode.getState().mode.kind === 'storyboard') setExplore()
          }}
        />
      </div>
    )
  }

  // MODE SWITCH: Dedicated full-viewport Illustrated Place Scene Stage (stays 100% inside Play View)
  if (playMode.kind === 'place') {
    const placeRec = data.places[playMode.placeKey] ?? null
    const placeTitle = placeName(data.places, playMode.placeKey)
    const placeDesc =
      typeof placeRec?.Now === 'string' && placeRec.Now.trim()
        ? placeRec.Now.trim()
        : typeof placeRec?.Looks === 'string' && placeRec.Looks.trim()
          ? placeRec.Looks.trim()
          : null
    const placeImgRaw =
      readPlaceStage(placeRec)?.backdrop ??
      placeRec?.Backdrop ??
      placeRec?.backdrop ??
      placeRec?.SceneImage ??
      placeRec?.Image ??
      placeRec?.image
    const placeBg = (typeof placeImgRaw === 'string' && placeImgRaw.trim() ? placeImgRaw.trim() : null) ?? stageBackdropImage
    const pTok = player ? (allTokens.find((t) => t.visitor.sheet === player) ?? null) : null
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <PlaceSceneView
          world={world}
          save={save}
          atmosphere={mapAtmosphere}
          mapUse={live}
          placeKey={playMode.placeKey}
          places={data.places}
          regions={regions}
          here={data.here}
          player={player}
          catalog={catalog}
          fallbackBackdropImage={stageBackdropImage}
          dayPhase={dayPhaseNow}
          clockLabel={clockLabelNow}
          onNavigatePlace={handleNavigatePlace}
          onOpenScreen={(nextScreen, nextSheet) => {
            if (nextSheet) setScreenSheet(nextSheet)
            setScreen(nextScreen)
          }}
          onStepOutside={setExplore}
        />
        {!embedded && (
          <PlayerChatOverlay
            worldId={world}
            saveId={save?.id ?? null}
            mapId={map.id}
            playerSheet={player}
            playerName={pTok?.visitor.name ?? player ?? 'Player'}
            playerImage={pTok?.visitor.image ?? null}
            partyIds={hud.partyIds}
            targetSheet={null}
            targetName={null}
            targetImage={null}
            tokens={allTokens}
            catalog={catalog}
            tileWidth={map.tile.w}
            tileFeet={tileFeet}
            placeKey={playMode.placeKey}
            placeName={placeTitle}
            placeDescription={placeDesc}
            backdropImage={placeBg}
            dayPhase={dayPhaseNow}
            clockLabel={clockLabelNow}
            atmosphere={playAtmosphere}
            hideLauncher
            onInspect={(inspectedSheet) => {
              setScreenSheet(inspectedSheet)
              setScreen('character')
            }}
          />
        )}
        {restModal && (
          <RestModal
            world={world}
            save={save}
            mapId={map.id}
            space={spaceId}
            placeKey={playMode.placeKey}
            partyIds={hud.partyIds}
            tokens={allTokens}
            catalog={catalog}
            payload={restModal}
            onClose={closeRestModal}
          />
        )}
        {lootModal && player && (
          <LootModal world={world} actorSheet={screenSheet ?? player} payload={lootModal} onClose={closeLootModal} />
        )}
        {lorePlate && <LorePlateModal payload={lorePlate} onClose={closeLorePlate} />}
        {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
      </div>
    )
  }

  // MODE SWITCH: Dedicated full-viewport Shop View (stays 100% inside Play View)
  if (playMode.kind === 'shop') {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <ShopView
          world={world}
          save={save}
          atmosphere={mapAtmosphere}
          shop={playMode.shop}
          partyIds={hud.partyIds}
          tokens={allTokens}
          catalog={catalog}
          placeKey={activePlaceKey}
          placeName={hud.placeName}
          backdropImage={stageBackdropImage}
          dayPhase={dayPhaseNow}
          clockLabel={clockLabelNow}
          onInspect={(inspectedSheet) => {
            setScreenSheet(inspectedSheet)
            setScreen('character')
          }}
          onClose={() => {
            const ret = playMode.shop.returnTo
            const merchant = playMode.shop.merchantSheet
            setExplore()
            if (ret === 'conversation' && merchant) {
              const tok = allTokens.find((t) => t.visitor.sheet === merchant)
              useDialogue.getState().openConversation(merchant, tok?.visitor.name ?? null)
            }
          }}
        />
        {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
      </div>
    )
  }

  // EXPLORE VIEW: Pure exploration map + BG3-style multi-target / splash ability targeting
  return (
    <div ref={exploreStageRef} className="relative min-h-0 flex-1 border border-line/40 tone-panel-40">
      <PlayStage
        world={world}
        save={save}
        triggers={triggers.triggers}
        onTrigger={triggers.fire}
        onGround={triggers.crossGround}
        onTime={setTime}
        onClock={setClock}
        onShown={setStageShown}
        planWalk={(start, path) => {
          const members = hud.partyIds.flatMap(id => {
            const record = allTokens.find(t => t.visitor.sheet === id)?.visitor.game ?? save?.characters[id]?.game
            return record && catalog ? [GameEntity.fromRecord(record, catalog)] : []
          })
          let seconds = 0
          let from = start
          for (const to of path) {
            const distance = Math.hypot(to.x - from.x, to.y - from.y)
            const terrain = resolveZoneStack({ spot: { layer: spaceId, at: to }, use: live, regions, places: data.places, map: held, placeKey: inside, exterior }).terrain
            const leg = planTravel(members, distance, terrain, save?.flags)
            if (typeof leg === 'string') {
              toast.info('Travel', leg)
              return null
            }
            seconds += leg.seconds
            from = to
          }
          if (save?.interior) setDeckWalk(n => n + 1)
          return seconds
        }}
        onWalked={(sheet, feet, seconds) => {
          if (seconds === undefined) exploreScene.walked(latestHud.current, sheet, feet)
          else if (seconds > 0) latestHud.current.clock?.pass(seconds, 'walk')
          void engine('worlds.wakeSpawners', { world, map: map.id, entering: false }).catch(failed('Could not wake proximity spawners'))
        }}
        map={space}
        held={held}
        insides={insides}
        onInside={enterInside}
        cellRegions={live.cellRegions}
        hereRegion={zoneStack.regionKey}
        entrances={spaceEntrances} placeObjects={placeObjects}
        places={data.places}
        here={data.here}
        place={`play.${world}.${map.id}`}
        tokens={allTokens}
        mine={player}
        onPlace={pickPlace}
        onBlankMenu={(e) => {
          if (targeting) {
            popLastTarget()
            return
          }
          if (aim) {
            setAim(null)
            return
          }
          openMenu(e, 'Terrain', [
            ...(shown ? [{ label: `Clear Selection (${shown})`, onSelect: () => pickPlace(null) }] : []),
            ...(who ? [{ label: 'End Conversation', onSelect: () => { setWho(null); useDialogue.getState().closeDialogue() } }] : [])
          ])
        }}
        onTarget={target}
        onTokenHover={(hovered) => {
          if (!targeting) return
          setHoveredTarget(hovered ? tokenKeyOf(hovered) : null)
        }}
        onCamera={setCamera}
        aiming={Boolean(targeting || aim)}
        aimRange={aimRange}
        splashCenter={exploreSplashPreview.splashCenter}
        splashRadius={exploreSplashPreview.splashRadius}
        highlightedTargetIds={highlightedTargetIds}
        activeActorId={actor?.visitor.token || actor?.visitor.sheet || null}
        partyIds={hud.partyIds}
        partyTravelMode={partyTravelMode}
        cameraFollow={cameraFollow}
        chunkRing={chunkRing}
        walkSpeedMultiplier={zoneStack.terrain?.speedMultiplier ?? 1}
        onPartyFollow={(positions) => {
          const entries = Object.entries(positions)
          if (!entries.length) return
          const nextStand = { ...latestStand.current }
          let changed = false
          for (const [key, pt] of entries) {
            const prev = nextStand[key]
            if (prev && prev.at.x === pt.x && prev.at.y === pt.y) continue
            nextStand[key] = { layer: spaceId, at: pt }
            changed = true
          }
          if (!changed) return
          savePositions({ ...use, stand: nextStand })
        }}
        tokenHandlers={combinedTokenHandlers}
        objects={objectHandlers(
          world,
          map.id,
          player,
          nav ? (t) => nav.walkTo(t) : undefined,
          nav ? (t, cb) => nav.smartApproach(t, cb) : undefined,
          (nextScreen) => setScreen(nextScreen),
          space.layers,
          object => Object.entries(live.entrances ?? {}).flatMap(([place, entry]) => {
            if (entry.object !== object.id || parentOf(data.places, place) !== inside) return []
            const title = placeName(data.places, place)
            const doorItems: MenuItem[] = entry.doors.length > 0
              ? entry.doors.map(door => ({
                  label: enterLabel(title, door, uses.find(u => u.map === door.destination)?.instance.name ?? door.destination),
                  icon: <DoorOpen className="h-4 w-4 text-ok" />,
                  onSelect: () => enterBy(place, door, object)
                }))
              : [{
                  label: `Enter ${title}`,
                  icon: <DoorOpen className="h-4 w-4 text-ok" />,
                  onSelect: () => enterScenePlace(place, object)
                }]
            return [
              ...doorItems,
              {
                label: `Inspect ${title}`,
                icon: <Eye className="h-4 w-4 text-secondary-ink" />,
                onSelect: () => pickPlace(place)
              }
            ]
          }),
          object => entityInPlay(object, map.id, save, catalog),
          object => {
            // Left-click enters directly without auto-walking (right-click handles moving & walking up).
            // If the object has an explicit Passage (e.g. Map / Floor / World), let its own `world.travel` verb run it.
            const hasExplicitPassage = piecesInPlay(object, map.id, save, catalog).some(
              (c) => c instanceof PassagePiece && c.configured
            )
            if (hasExplicitPassage) return null
            const match = Object.entries(live.entrances ?? {}).find(
              ([place, entry]) => entry.object === object.id && parentOf(data.places, place) === inside
            )
            if (!match) return null
            const [place, entry] = match
            if (entry.doors.length === 0) return () => void handleNavigatePlace(place, undefined, undefined, false, true)
            if (entry.doors.length === 1) return () => void handleNavigatePlace(place, undefined, entry.doors[0].id, false, true)
            return null
          }
        )}
        onNavigation={setNav}
        className="h-full"
      />

      {/* SPLIT-PASS MULTI-EFFECT VISUAL STACK: Lighting z-[1], Atmosphere/Lens z-[15] (cleanly below HUD z-20/25), Impact z-[45] */}
      <VisualEffectsLayer
        effects={activeZoneEffects}
        weather={activeWeatherId}
        moodPreset={activeMoodPreset}
        moodStrength={activeMoodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ="z-[45]"
        targetRef={exploreStageRef}
        busScope="play"
      />

      {/* FRAMELESS CINEMATIC REGION ARRIVAL BANNER */}
      <RegionBanner stack={zoneStack} />

      <MapLayerSwitcher map={shownMap} held={held} active={spaceId} onPick={(layer) => lookAtSpace(layer.id)} className="absolute bottom-3 left-3 z-25" />

      {/* SHARED BG3-STYLE MULTI-TARGET / CLEAVE / GROUP CONFIRM BAR (EXPLORE MODE) */}
      {targeting && (
        <div className="pointer-events-none absolute inset-x-4 bottom-24 z-30 flex justify-center">
          <TargetingConfirmBar
            nameOf={(id) => allTokens.find((t) => tokenKeyOf(t) === id || t.visitor.sheet === id)?.visitor.name ?? id}
            previewIds={exploreSplashPreview.previewIds}
            onConfirm={(ids) => castExploreTargets(targeting.abilityUid, targeting.abilityLabel, ids)}
            className="max-w-3xl"
          />
        </div>
      )}

      {/* LIVE WORLD EVENT TRIGGER BANNER (INCLUDING CAMP AMBUSHES) */}
      {eventBanner && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-35 flex max-w-[min(560px,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 border border-accent tone-panel-95 px-4 py-2 font-ui shadow-2xl">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
              {eventBanner.isAmbush ? 'CAMP AMBUSH EVENT' : 'WORLD EVENT ACTIVE'}
            </span>
            <span className="truncate text-[13px] font-bold text-ink">{eventBanner.title}</span>
            {eventBanner.premise && (
              <span className="truncate text-[11px] text-dim">{eventBanner.premise}</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                const id = eventBanner.eventId
                showEventBanner(null)
                void openMetaScene(world, id).catch(failed('Could not open world event scene'))
              }}
            >
              Play Scene
            </Button>
            <Button size="sm" variant="ghost" onClick={() => showEventBanner(null)}>
              Later
            </Button>
          </div>
        </div>
      )}

      {/* NO PLAYER BANNER - INTERACTIVE TO CHOOSE CHARACTER IMMEDIATELY */}
      {!player && (
        <div className="pointer-events-auto absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-3 border border-alert tone-panel-95 px-4 py-2 shadow-[0_8px_24px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]">
          <span className="font-ui text-[11px] font-bold text-alert">[ ! NO ACTIVE PLAYER CHARACTER ]</span>
          <span className="text-[12px] text-dim">Select which character you are playing as:</span>
          <Button
            size="sm"
            variant="primary"
            icon={<UserPlus className="h-3.5 w-3.5" />}
            onClick={() => setShowPickPlayer(true)}
            className="text-[11px]"
          >
            SELECT CHARACTER
          </Button>
        </div>
      )}

      {/* MODAL TO PICK ACTIVE PLAYER CHARACTER */}
      {showPickPlayer && (
        <Modal
          open={true}
          title="Select Active Player Character"
          onClose={() => setShowPickPlayer(false)}
        >
          <div className="flex flex-col gap-3 font-ui">
            <p className="text-[12px] text-dim">
              Choose a character from your library to take control of in this world:
            </p>
            <EntryPicker
              kind="sheet"
              title="Select Character"
              inline
              onClose={() => setShowPickPlayer(false)}
              onPick={async (hit) => {
                setShowPickPlayer(false)
                try {
                  await engine('worlds.setPlayer', { id: world, sheet: hit.id })
                  await bringHere(world, hit.id)
                  if (!use.stand[hit.id]) {
                    const current = await engine('saves.current', { world })
                    if (current) await engine('saves.standAtArrival', { id: current.id, map: use.map, token: hit.id })
                  }
                  toast.success('Player Selected', `Now playing as ${hit.title}`)
                } catch (err) {
                  failed('Could not set player')(err)
                }
              }}
            />
          </div>
        </Modal>
      )}

      <exploreScene.Screen hud={hud} />
      <PlayDebugMenu
        world={world}
        mapId={map.id}
        player={player}
        triggers={triggers.triggers}
        onFireTrigger={(t) => void triggers.activate(t, player ?? '')}
        onEnterStoryboard={(boardId) => enterStoryboard(boardId)}
      />
      {restModal && (
        <RestModal
          world={world}
          save={save}
          mapId={map.id}
          space={spaceId}
          placeKey={hud.placeKey}
          partyIds={hud.partyIds}
          tokens={allTokens}
          catalog={catalog}
          payload={restModal}
          onClose={closeRestModal}
        />
      )}
      {lootModal && player && (
        <LootModal world={world} actorSheet={screenSheet ?? player} payload={lootModal} onClose={closeLootModal} />
      )}
      {lorePlate && <LorePlateModal payload={lorePlate} onClose={closeLorePlate} />}
      {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
    </div>
  )
}

export function WorldPlay({ world, embedded = false }: { world: string; embedded?: boolean }) {
  const read = useWorldMapOutlines(world)
  const outlines = read?.outlines
  const uses = read?.uses ?? null
  const atlas = read
  const player = useWorldPlayer(world)
  const here = usePresenceData(world)
  const at = here ? (Object.entries(here).find(([, list]) => list.some((v) => v.sheet === player))?.[0] ?? null) : null
  const [picked, setPicked] = useState<string | null>(null)
  // Whatever still has someone waiting to pass is let go of when Play closes: they stay where they are.
  useEffect(() => () => void engine('worlds.dropCrossings', { world }).catch(noteFailure('play', 'Could not let go of those waiting to pass')), [world])
  const standingMap = uses?.find(u => player && u.stand[player])?.map
  useEffect(() => {
    if (standingMap) setPicked(standingMap)
  }, [standingMap])
  const home = standingMap ?? uses?.find((u) => at && u.entrances?.[at])?.map ?? uses?.[0]?.map ?? null
  const current = uses?.find((u) => u.map === picked)?.map ?? home
  const held = useHeldMap(world, outlines?.find((o) => o.use.map === current))
  if (uses && !uses.length) return <EmptyState title="Nothing to play on yet">Use a map in this world's Maps tab, add its entrances, and put your character in one with Start here.</EmptyState>
  return (
    <div className="relative flex min-h-0 flex-1 flex-col h-full">
        {!embedded && uses && uses.length > 1 && (
          <div className="pointer-events-auto absolute left-1/2 top-2.5 z-30 -translate-x-1/2">
            <ShellTabs
              value={current ?? ''}
              options={uses.map((u) => ({ value: u.map, label: u.instance.name }))}
              onChange={setPicked}
            />
          </div>
        )}
        {current && here && atlas && held && (
          <WorldMapLoad key={current} world={world} mapId={current} atlas={atlas}>
            {(_map, use, data) => !mapSpaces(held.outline).length ? <EmptyState title="This map has no map layer" /> : <PlayMap world={world} map={held.outline} held={held} use={use} uses={atlas.uses} outlines={outlines ?? []} data={data} player={player} at={at} onGo={setPicked} embedded={embedded} />}
          </WorldMapLoad>
        )}
    </div>
  )
}
