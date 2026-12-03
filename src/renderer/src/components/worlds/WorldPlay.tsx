import { useState, useEffect, useMemo, useRef } from 'react'
import { Footprints, MessageSquarePlus, Swords, UserPlus } from 'lucide-react'
import { recordHealth, recordStat, resourcesOf, usableAbilities } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { mapArea, mapInPlay, mapUseInPlay, placePath, type MapData, type PlaceVisitor, type WorldMapUse } from '@shared/maps'
import { showName } from '@shared/ids'
import { placedKey } from '@shared/effects'
import type { MapToken } from '../maps/TokenLayer'
import type { EffectTargetRef } from '@shared/effects'
import { ActionBar, Button, EmptyState, Eyebrow, Modal, ShellTabs, openMenu, type MenuItem } from '../ui'
import { SlateContainer } from '../entries/EntrySlate'
import { Markdown } from '../chat/Markdown'
import { EntryPicker } from '../library/EntryPicker'
import { bringHere } from '../play/bringHere'
import { engine } from '../../lib/ipc'
import { useLive, useLibraryData } from '../../lib/useLive'
import { useKindEntries } from '../../views/data/useKindEntries'
import { startChatItems } from '../../views/data/entryMenu'
import { useEscapeLayer } from '../../lib/escape'
import { PlayStage, type ClockControls, type StageNavigation } from './PlayStage'
import type { ClockView } from '../../game/explore/WorldClock'
import type { View } from '../../game/engine/Camera'
import { GameScreens } from '../play/screens'
import { BattleView } from '../play/battle/BattleView'
import { exploreScene } from '../play/scenes/exploreScene'
import type { PlayAim, PlayHud } from '../play/scenes/PlayScene'
import { TargetingConfirmBar } from '../play/targeting/TargetingConfirmBar'
import { resolveSplashIdsOnMap, useTargeting } from '../play/targeting/targetingStore'
import { useLatest } from '../../game/react/useLatest'
import { SavePicker } from '../play/SavePicker'
import { useCurrentSave } from '../play/useSaves'
import { useTriggerPlay } from '../play/triggers/useTriggerPlay'
import { isTypingTarget, matchesKeybind } from '../../store/keybinds'
import { useGameplaySettings } from '../play/settings/gameplaySettingsStore'
import '../play/triggers'
import { useWorldViewHost } from '../play/viewActs'
import { CharacterRow } from '../maps/CharacterRow'
import { SheetPortrait } from '../data/SheetPortrait'
import { RecordBars } from '../game/ResourceBars'
import { useGameCatalog } from '../game/useGameCatalog'
import { placeName } from '../maps/placeShapes'
import { useWorldMaps } from '../maps/useMap'
import { usePresenceData } from '../maps/usePresence'
import { WorldMapLoad } from '../maps/WorldMapView'
import { EventsBadge } from '../worldEvents/EventsBadge'
import { objectHandlers } from '../maps/objectActions'
import { useMapTokens } from '../maps/useMapTokens'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import type { PlaceData } from '../maps/usePlaceRecords'
import { PlayList } from '../play/PlayList'
import { placePlay } from '../play/playHolder'
import { useWorldPlayer } from '../play/useWorldPlayer'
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
import { ShopView } from '../play/ShopView'
import { MetaNarrativeView } from '../play/MetaNarrativeView'
import { openMetaScene } from '../worldEvents/useMetaScene'
import { isWaiting, useWorldEvents } from '../worldEvents/useWorldEvents'

const agentsOf = (here: PlaceVisitor[]) => here.flatMap((v) => (v.agent ? [v.agent] : []))

function PlayCard({ world, placeKey, data, player, onClose }: { world: string; placeKey: string; data: PlaceData; player: string | null; onClose: () => void }) {
  const [expanded, setExpanded] = useState(true)
  const { places, here } = data
  const place = places[placeKey] ?? {}
  const now = typeof place.Now === 'string' ? place.Now : ''
  const there = here[placeKey] ?? []
  const breadcrumb = placePath(places, placeKey).map((k) => placeName(places, k)).join(' › ')
  const actions: MenuItem[] = [{ label: 'Continue here', icon: <MessageSquarePlus />, children: startChatItems(sceneLink(`@world:${world}/place/${placeKey}`, player) ?? '', agentsOf(there)) }]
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
        <PlayList play={placePlay(world, placeKey, place, player, agentsOf(there))} />
      </div>
      <ActionBar items={actions} className="shrink-0 border-t border-line/40 p-2.5" />
    </SlateContainer>
  )
}

function PlayMap({ world, map, use, uses, data, player, at, onGo, embedded = false, inspectMe = 0 }: { world: string; map: MapData; use: WorldMapUse; uses: WorldMapUse[]; data: PlaceData; player: string | null; at: string | null; onGo: (map: string) => void; embedded?: boolean; inspectMe?: number }) {
  const [looking, setLooking] = useState<string | null>(at)
  const [who, setWho] = useState<string | null>(null)
  const [time, setTime] = useState<ClockView | null>(null)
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
  const flagState = JSON.stringify([save?.flags ?? {}, save?.thingFlags ?? {}])
  const shownMap = useMemo(() => mapInPlay(map, use, save?.flags ?? {}, (id) => save?.thingFlags[placedKey({ map: map.id, id })] ?? {}), [map, use.layerGating, use.propGating, use.layers, use.layerOf, flagState])
  const live = useMemo(() => mapUseInPlay(use, save?.flags ?? {}), [use, flagState])

  const timeDef = catalog ? (catalog.time(save?.clockId ?? '') ?? catalog.times()[0] ?? null) : null
  const roundSeconds = timeDef?.roundSeconds ?? 0
  const tileFeet = timeDef?.tileFeet ?? 5
  const battle = useGameState((s) => s.battle)
  const sheets = useKindEntries('sheet')

  // Auto-place player character at map center if not yet positioned on this map
  useEffect(() => {
    if (!player || !world || !map || !sheets) return
    if (!sheets.some((s) => s.id === player)) return
    if (!use.stand[player]) {
      const area = mapArea(map)
      const at = {
        x: Math.max(16, Math.round(area.w / 2)),
        y: Math.max(16, Math.round(area.h / 2))
      }
      const next: WorldMapUse = {
        ...use,
        stand: {
          ...use.stand,
          [player]: { at, actions: '', decisions: '' }
        }
      }
      void engine('worlds.saveMapUse', { id: world, use: next }).catch(failed('Could not auto-place player token'))
    }
  }, [player, world, map, use, sheets])

  // Wake real creature spawners for this map & save on enter
  useEffect(() => {
    if (!world || !map.id || !save?.id) return
    void engine('worlds.wakeSpawners', { world, map: map.id, entering: true }).catch(failed('Could not wake map spawners'))
  }, [world, map.id, save?.id])

  const pickPlace = (key: string | null) => {
    setWho(null)
    setLooking(key)
  }

  const pickWhoRef = useRef<(id: string) => void>(() => undefined)

  const people = useMapTokens({
    world,
    use,
    places: data.places,
    player,
    editing: false,
    onSelect: (sheet) => pickWhoRef.current(sheet),
    save: (next) => void engine('worlds.saveMapUse', { id: world, use: next }).catch(failed('Could not save it')),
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
  const refOf = (picked: { sheet: string | null; token?: string }): EffectTargetRef | null =>
    picked.sheet ? { sheet: picked.sheet } : picked.token ? { creature: picked.token } : null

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

  const castAt = (aimed: PlayAim, user: MapToken, picked: { sheet: string | null; token?: string; at: { x: number; y: number }; label: string }) => {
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

  const triggers = useTriggerPlay({ world, map, use, uses, save, catalog, tokens: allTokens, onGo })
  useWorldViewHost({ world, map, save, catalog, tokens: allTokens, goTo: triggers.goTo, stand: triggers.stand })
  const shown = looking && data.places[looking] ? looking : null
  const token =
    who && who !== player
      ? (allTokens.find((t) => (t.visitor.token === who || t.visitor.sheet === who) && t.visitor.sheet !== player) ?? null)
      : null
  const deck = useDeckInUse(player ? { character: player } : null)
  const where = worldWhere(at ? `@world:${world}/place/${at}` : null, at ? agentsOf(data.here[at] ?? []) : [], world, player)
  useEscapeLayer(shown !== null || token !== null, () => {
    pickPlace(null)
    useDialogue.getState().closeDialogue()
  })
  useEscapeLayer(aim !== null, () => setAim(null))
  const target = (picked: { sheet: string | null; token?: string; at: { x: number; y: number }; label: string }) => {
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
  useEffect(() => {
    if (catalog && allTokens.some((t) => t.visitor.game)) return
    const targetSheet = screenSheet ?? player
    if (!targetSheet) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      const sheetCode = useGameplaySettings.getState().settings.keybinds.sheet?.code ?? 'KeyC'
      if (e.code === sheetCode) {
        e.preventDefault()
        setScreenSheet(targetSheet)
        setScreen('character')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [catalog, allTokens, screenSheet, player])

  const hud: PlayHud = {
    world,
    saveId: save?.id ?? null,
    mapId: map.id,
    embedded,
    tokens: allTokens,
    camera,
    player,
    partyIds: save?.party?.length ? save.party : (player ? [player] : []),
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
    placeKey: shown ?? at,
    placeName: (shown ?? at) ? placeName(data.places, (shown ?? at)!) : null,
    placeCard: shown ? <PlayCard world={world} placeKey={shown} data={data} player={player} onClose={() => pickPlace(null)} /> : null,
    cardHand: deck ? <CardHand entries={deck.entries} buttons formsFor={(card) => cardForms(card, where)} onPlay={(card, form) => void playCard(card, deck.ref, where, form)} className="!absolute inset-x-0 bottom-0" /> : null
  }
  const latestHud = useLatest(hud)

  // Target interaction hotkeys (Explore mode only — BattleView owns combat hotkeys)
  useEffect(() => {
    if (battle || !token || token.visitor.sheet === player) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || isTypingTarget(e)) return

      const cancelCode = useGameplaySettings.getState().settings.keybinds.cancel?.code ?? 'Escape'
      const sheetCode = useGameplaySettings.getState().settings.keybinds.sheet?.code ?? 'KeyC'
      if (e.code === cancelCode && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setWho(null)
        useDialogue.getState().closeDialogue()
      } else if (matchesKeybind('tactical.targetTalk', e)) {
        e.preventDefault()
        exploreScene.talk(token)
      } else if (matchesKeybind('tactical.targetApproach', e)) {
        e.preventDefault()
        if (nav) nav.smartApproach(token.at, () => undefined)
      } else if (e.code === sheetCode && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setScreenSheet(token.visitor.sheet)
        setScreen('character')
      } else if (matchesKeybind('tactical.targetAttack', e)) {
        e.preventDefault()
        exploreScene.act(token, latestHud.current)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [battle, token, player, nav])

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
                exploreScene.talk(t)
              }
            },
            {
              label: 'Move towards creature',
              icon: <Footprints className="h-4 w-4" />,
              onSelect: () => {
                if (nav) nav.smartApproach(t.at, () => undefined)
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

  const playMode = usePlayMode((s) => s.mode)
  const setExplore = usePlayMode((s) => s.setExplore)
  const restModal = usePlayMode((s) => s.restModal)
  const closeRestModal = usePlayMode((s) => s.closeRestModal)
  const lorePlate = usePlayMode((s) => s.lorePlate)
  const closeLorePlate = usePlayMode((s) => s.closeLorePlate)
  const eventBanner = usePlayMode((s) => s.eventBanner)
  const showEventBanner = usePlayMode((s) => s.showEventBanner)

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
    const findLayerImg = (layers: typeof map.layers): string | null => {
      for (const l of layers) {
        if (!l.visible) continue
        if (l.kind === 'image' && l.image) return l.image
        if (l.kind === 'group') {
          const nested = findLayerImg(l.layers)
          if (nested) return nested
        }
      }
      return null
    }
    const fallbackBackdropImage = findLayerImg(shownMap.layers)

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
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <MetaNarrativeView
          worldId={world}
          eventId={playMode.eventId}
          sessionId={playMode.sessionId}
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

  // MODE SWITCH: Dedicated full-viewport Shop View (stays 100% inside Play View)
  if (playMode.kind === 'shop') {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border border-line/40 tone-panel-40">
        <ShopView
          world={world}
          save={save}
          shop={playMode.shop}
          partyIds={hud.partyIds}
          tokens={allTokens}
          catalog={catalog}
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
    <div className="relative min-h-0 flex-1 border border-line/40 tone-panel-40">
      <PlayStage
        world={world}
        save={save}
        triggers={live.triggers ?? []}
        onTrigger={triggers.fire}
        onTime={setTime}
        onClock={setClock}
        onWalked={(sheet, feet) => {
          exploreScene.walked(latestHud.current, sheet, feet)
          void engine('worlds.wakeSpawners', { world, map: map.id, entering: false }).catch(failed('Could not wake proximity spawners'))
        }}
        map={shownMap}
        shapes={live.shapes}
        places={data.places}
        here={data.here}
        place={`play.${world}.${map.id}`}
        tokens={allTokens}
        mine={player}
        selected={shown}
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
        tokenHandlers={combinedTokenHandlers}
        objects={objectHandlers(
          world,
          map.id,
          player,
          nav ? (t) => nav.walkTo(t) : undefined,
          nav ? (t, cb) => nav.smartApproach(t, cb) : undefined
        )}
        onNavigation={setNav}
        className="h-full"
      />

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
                    const area = mapArea(map)
                    const next = {
                      ...use,
                      stand: {
                        ...use.stand,
                        [hit.id]: {
                          at: {
                            x: Math.max(16, Math.round(area.w / 2)),
                            y: Math.max(16, Math.round(area.h / 2))
                          },
                          actions: '',
                          decisions: ''
                        }
                      }
                    }
                    await engine('worlds.saveMapUse', { id: world, use: next })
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
      {restModal && (
        <RestModal
          world={world}
          save={save}
          mapId={map.id}
          placeKey={hud.placeKey}
          partyIds={hud.partyIds}
          tokens={allTokens}
          catalog={catalog}
          payload={restModal}
          onClose={closeRestModal}
        />
      )}
      {lorePlate && <LorePlateModal payload={lorePlate} onClose={closeLorePlate} />}
      {catalog && <GameScreens open={screen} sheet={screenSheet ?? player} partyIds={hud.partyIds} tokens={allTokens} catalog={catalog} onOpen={setScreen} onSheet={setScreenSheet} onAim={aimAbility} />}
    </div>
  )
}

function You({
  player,
  onPick,
  onInspect
}: {
  player: string | null
  onPick?: () => void
  onInspect?: () => void
}) {
  const visitors = useLibraryData(() => (player ? engine('places.visitors', { sheets: [player] }) : Promise.resolve([] as PlaceVisitor[])), `you.${player}`) ?? []
  const me = visitors[0] ?? null
  const catalog = useGameCatalog()
  if (!player) {
    return (
      <Button
        size="sm"
        variant="primary"
        icon={<UserPlus className="h-3 w-3" />}
        onClick={onPick}
        className="h-6 border-alert bg-alert/20 text-alert hover:bg-alert/30 text-[10px]"
        title="Pick which character you are playing as"
      >
        [ SELECT CHARACTER TO PLAY ]
      </Button>
    )
  }
  return (
    <span
      className="flex items-center gap-2 cursor-pointer hover:opacity-90"
      onClick={() => onInspect?.()}
      title="Inspect character (stays in Play View)"
    >
      <SheetPortrait image={me?.image ?? null} className="h-7 w-7 border border-accent" />
      <span className="flex flex-col">
        <span className="text-[12.5px] font-semibold text-ink">{me?.name ?? player}</span>
        {(() => {
          if (me?.game && catalog) {
            const ent = GameEntity.fromRecord(me.game, catalog)
            const gHp = recordHealth(me.game, catalog)
            const gAc = recordStat(me.game, catalog, 'armour')
            const extras = resourcesOf(ent)
              .filter((r) => r.stat.toLowerCase() !== 'health' && r.stat.toLowerCase() !== 'hp')
              .map((r) => `${r.label} ${Math.round(r.current)}/${Math.round(r.max)}`)
            const parts = [
              gHp ? `HP ${gHp.cur}/${gHp.max}` : '',
              ...extras,
              gAc !== null ? `AC ${Math.round(gAc)}` : ''
            ].filter(Boolean)
            return <span className="font-ui text-[10.5px] text-dim">{parts.join(' · ') || 'Player Character'}</span>
          }
          return <span className="font-ui text-[10.5px] text-dim">Player Character</span>
        })()}
      </span>
      {me?.game && catalog && (
        <span className="w-28">
          <RecordBars record={me.game} catalog={catalog} compact />
        </span>
      )}
    </span>
  )
}

export function WorldPlay({ world, embedded = false }: { world: string; embedded?: boolean }) {
  const uses = useWorldMaps(world)
  const player = useWorldPlayer(world)
  const here = usePresenceData(world)
  const at = here ? (Object.entries(here).find(([, list]) => list.some((v) => v.sheet === player))?.[0] ?? null) : null
  const [picked, setPicked] = useState<string | null>(null)
  const [showTopPickModal, setShowTopPickModal] = useState(false)
  const [inspectMe, setInspectMe] = useState(0)
  const home = uses?.find((u) => at && u.shapes[at])?.map ?? uses?.[0]?.map ?? null
  const current = uses?.find((u) => u.map === picked)?.map ?? home
  const names = useLive(() => engine('maps.list'), 'maps.changed')
  if (uses && !uses.length) return <EmptyState title="Nothing to play on yet">Use a map in this world's Maps tab, draw its places, and put your character in one with Start here.</EmptyState>
  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${embedded ? 'h-full gap-0' : 'gap-2'}`}>
        {!embedded && (
          <div className="flex items-center gap-3">
            <You
              player={player}
              onPick={() => setShowTopPickModal(true)}
              onInspect={() => setInspectMe((n) => n + 1)}
            />
            <span className="flex-1" />
            <EventsBadge worldId={world} />
            <SavePicker world={world} />
            {uses && uses.length > 1 && <ShellTabs value={current ?? ''} options={uses.map((u) => ({ value: u.map, label: names?.find((m) => m.id === u.map)?.name ?? u.map }))} onChange={setPicked} />}
          </div>
        )}
        {showTopPickModal && (
          <Modal
            open={true}
            title="Select Active Player Character"
            onClose={() => setShowTopPickModal(false)}
          >
            <div className="flex flex-col gap-3 font-ui">
              <p className="text-[12px] text-dim">
                Choose which character you want to control in this world:
              </p>
              <EntryPicker
                kind="sheet"
                title="Select Character"
                inline
                onClose={() => setShowTopPickModal(false)}
                onPick={async (hit) => {
                  setShowTopPickModal(false)
                  try {
                    await engine('worlds.setPlayer', { id: world, sheet: hit.id })
                    await bringHere(world, hit.id)
                    const targetUse = uses?.find((u) => u.map === current) ?? uses?.[0]
                    if (targetUse && !targetUse.stand[hit.id]) {
                      const stand = {
                        ...targetUse.stand,
                        [hit.id]: { at: { x: 400, y: 300 }, actions: '', decisions: '' }
                      }
                      await engine('worlds.saveMapUse', { id: world, use: { ...targetUse, stand } })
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
        {current && here && (
          <WorldMapLoad key={current} world={world} mapId={current}>
            {(map, use, data) => <PlayMap world={world} map={map} use={use} uses={uses ?? []} data={data} player={player} at={at} onGo={setPicked} embedded={embedded} inspectMe={inspectMe} />}
          </WorldMapLoad>
        )}
    </div>
  )
}
