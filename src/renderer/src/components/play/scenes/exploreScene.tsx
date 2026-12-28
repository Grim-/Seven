import type { InteractionKey } from '@shared/game/components/InteractionPoint'
import { beingTalk } from '../beingTokens'
import { useState } from 'react'
import { Crosshair, Crown, DoorOpen, Flame, Layers, MessageCircle, Navigation, Users } from 'lucide-react'
import { heldItems, CommandTable, Progression, matchingFactionAuthority, recordHealth, recordStat } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { defaultDialogueTree } from '@shared/game/dialogue'
import { hasStoryboardBinding } from '@shared/game/storyboards'
import { showName } from '@shared/ids'
import { splitNpcRef } from '@shared/worldNpcs'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { failed } from '../../../lib/notify'
import { tokenPoint, type MapToken } from '../../maps/TokenLayer'
import { buffChips } from '../battle/buffChips'
import { useDialogue } from '../dialogue/dialogueStore'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'
import { useGameState } from '../state/gameStateStore'
import { usePlayMode } from '../state/playModeStore'
import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { findGameplaySession } from '../gameplaySession'
import { useSessions } from '../../../store/sessions'
import { ANY_STATE, useKeyActions } from '../../../store/keybinds'
import { PLAY_FOCUS_KEYS, PLAY_PARTY_KEY } from '../playKeybinds'
import { cn } from '../../../lib/cn'
import {
  AgentNarrationStream,
  MovablePartyHud,
  MovableTargetHud,
  PartyHub,
  PlayCardHand,
  PlayerChatOverlay,
  SpeechBubbleOverlay,
  type PartyPlateEntry,
  type UnitCardData
} from '../hud'
import { ClockHud } from '../hud/ClockHud'
import { StageVeil } from '../hud/StageVeil'
import { StageWorkNote } from '../hud/StageWorkNote'
import { stageVeiled, useStageWork } from '../hud/stageWork'
import { VoyageBar } from '../hud/VoyageBar'
import { GameMenu } from '../screens'
import type { PlayHud, PlayScene } from './PlayScene'
import { battleScene } from './battleScene'

function gameSubtitleOf(visitor: MapToken['visitor'], catalog: Catalog | null): string | null {
  if (!visitor.game || !catalog) return null
  const ent = GameEntity.fromRecord(visitor.game, catalog)
  const level = ent.comp(Progression)?.level ?? null
  const cls =
    ent
      .comp(Progression)
      ?.held.filter((c) => c.isActive())
      .map((c) => c.title || c.id)
      .filter(Boolean)
      .join(' / ') ?? ''
  if (cls && level) return `Lv ${level} ${cls}`
  if (cls) return cls
  if (level) return `Level ${level}`
  return null
}

function partyEntriesOf(hud: PlayHud): PartyPlateEntry[] {
  const defaultAc = hud.catalog?.stat('armour')?.default ?? 0
  const partySet = new Set(hud.partyIds.length ? hud.partyIds : (hud.player ? [hud.player] : []))
  return hud.tokens
    .filter((t) => t.visitor.source !== 'creature' && partySet.has(t.visitor.sheet))
    .sort((a, b) => Number(b.visitor.sheet === hud.player) - Number(a.visitor.sheet === hud.player))
    .map((t) => {
      const gHp = recordHealth(t.visitor.game, hud.catalog)
      const hp = gHp ? { cur: gHp.cur, max: gHp.max } : (t.visitor.hp ?? { cur: 0, max: 0 })
      const ac = recordStat(t.visitor.game, hud.catalog, 'armour') ?? defaultAc
      return {
        game: t.visitor.game,
        unit: {
          id: t.visitor.token || t.visitor.sheet,
          name: t.visitor.name,
          sheet: t.visitor.sheet,
          image: t.visitor.image ?? null,
          subtitle: gameSubtitleOf(t.visitor, hud.catalog),
          ac,
          hp,
          conditions: t.visitor.game ? buffChips(t.visitor.game, hud.catalog, hud.roundSeconds) : [],
          isPlayer: t.visitor.sheet === hud.player,
          isActiveTurn: false,
          isSelected: t.visitor.sheet !== hud.player && hud.who === (t.visitor.token || t.visitor.sheet),
          faction: t.visitor.faction ?? 'PARTY'
        }
      }
    })
}

function targetOf(target: MapToken, hud: PlayHud): UnitCardData {
  const defaultAc = hud.catalog?.stat('armour')?.default ?? 0
  const gHp = recordHealth(target.visitor.game, hud.catalog)
  const hp = gHp ? { cur: gHp.cur, max: gHp.max } : (target.visitor.hp ?? { cur: 0, max: 0 })
  const ac = recordStat(target.visitor.game, hud.catalog, 'armour') ?? defaultAc
  return {
    id: target.visitor.token || target.visitor.sheet,
    name: target.visitor.name,
    sheet: target.visitor.sheet,
    image: target.visitor.image ?? null,
    subtitle: gameSubtitleOf(target.visitor, hud.catalog),
    ac,
    hp,
    conditions: target.visitor.game ? buffChips(target.visitor.game, hud.catalog, hud.roundSeconds) : [],
    isPlayer: false,
    isSelected: true,
    faction: target.visitor.faction ?? (target.visitor.source === 'creature' ? 'CREATURE' : 'NPC')
  }
}

function engage(target: MapToken, hud: PlayHud): void {
  if (!hud.player) return
  void useGameState.getState().startBattle(hud.player, [target.visitor.token || target.visitor.sheet])
}

function ExploreScreen({ hud }: { hud: PlayHud }) {
  const [partyOpen, setPartyOpen] = useState(false)
  const partyTravelMode = useGameplaySettings((s) => s.settings.partyTravelMode)
  const cameraFollow = useGameplaySettings((s) => s.settings.cameraFollow)
  const updateSettings = useGameplaySettings((s) => s.update)
  const enterShop = usePlayMode((s) => s.enterShop)
  const enterCommandTable = usePlayMode((s) => s.enterCommandTable)
  const factions = useLive(() => engine('factions.list', { world: hud.world, layer: 'play' }), 'factions.changed', [hud.world]) ?? []
  const openRestModal = usePlayMode((s) => s.openRestModal)
  const openLootModal = usePlayMode((s) => s.openLootModal)
  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, hud.world, hud.saveId)
  const narrationSessionId = gameplaySession?.id ?? null
  const sessionRunning = useSessions((s) => (narrationSessionId ? Boolean(s.running[narrationSessionId]) : false))
  const conversationOpen = useDialogue((s) => s.conversationOpen || Boolean(s.activeNode))
  const openConversation = useDialogue((s) => s.openConversation)
  const target = hud.target && hud.target.visitor.sheet !== hud.player ? hud.target : null
  const playerToken = hud.player ? (hud.tokens.find((t) => t.visitor.sheet === hud.player) ?? null) : null
  const playerEntity = playerToken?.visitor.game && hud.catalog ? GameEntity.fromRecord(playerToken.visitor.game, hud.catalog) : null
  const playerName = playerToken?.visitor.name ?? hud.player ?? 'Player'
  const playerImage = playerToken?.visitor.image ?? null
  const sheet = hud.screenSheet ?? hud.player
  const party = partyEntriesOf(hud)
  const targetUnit = target ? targetOf(target, hud) : null
  const partySet = new Set(hud.partyIds)
  const approach = (action: InteractionKey, run: () => void) => {
    if (target && hud.nav) hud.nav.smartApproach(tokenPoint(target, action), run)
    else run()
  }
  const talkToBody = target?.being ? beingTalk(target, hud.catalog) : undefined
  const targetIsParty = Boolean(target?.visitor.sheet && partySet.has(target.visitor.sheet))
  const targetIsCreature = Boolean(
    target &&
      (target.visitor.source === 'creature' ||
        target.visitor.sheet.startsWith('spawner:') ||
        target.visitor.token.startsWith('creature:'))
  )

  const fieldCommandItem = (() => {
    if (!playerEntity || !playerToken?.visitor.game) return null
    for (const it of heldItems(playerEntity, { wornFirst: true })) {
      const ct = it.comp(CommandTable)
      if (!ct) continue
      if (!ct.usable()) continue
      const faction = factions.find((f) => f.id === ct.factionId)
      if (!faction || !hud.catalog) continue
      if (matchingFactionAuthority(playerToken.visitor.game, hud.catalog, faction, ct.requiredRank ? { atLeastRank: ct.requiredRank } : {})) return { item: it, ct }
    }
    return null
  })()

  const focusSheet = (targetSheetId: string | null) => {
    const tok = targetSheetId
      ? (hud.tokens.find((t) => t.visitor.sheet === targetSheetId || t.visitor.token === targetSheetId) ?? playerToken)
      : playerToken
    if (tok) hud.nav?.centerOn?.(tok.at)
    else hud.nav?.resetCamera?.()
  }

  useKeyActions([
    { id: PLAY_PARTY_KEY, state: ANY_STATE, once: true, run: () => setPartyOpen((prev) => !prev) },
    ...PLAY_FOCUS_KEYS.map((id) => ({ id, state: ANY_STATE, once: true, when: () => !conversationOpen, run: () => focusSheet(hud.screenSheet ?? hud.player) }))
  ])
  const stageWork = useStageWork(hud.mapId)
  const veiled = stageVeiled(hud.stageShown, hud.mapStocked, stageWork)

  return (
    <>
      {veiled && <StageVeil work={stageWork} backdropImage={hud.backdropImage} dayPhase={hud.dayPhase} />}
      <SpeechBubbleOverlay tokens={hud.tokens} camera={hud.camera} />

      {/* BG3-STYLE ILLUSTRATED PARTY PORTRAIT CARDS (UPPER-LEFT EDGE, ZERO BLACK BOXES) */}
      {!conversationOpen && (
        <MovablePartyHud
          party={party}
          catalog={hud.catalog}
          onSelect={(s) => hud.setScreenSheet(s)}
          onFocus={(s) => focusSheet(s)}
          onInspect={(s) => {
            hud.setScreenSheet(s)
            hud.setScreen('character')
          }}
          onScreen={(s, screen) => {
            hud.setScreenSheet(s)
            hud.setScreen(screen)
          }}
        />
      )}

      {/* ILLUSTRATED TARGET CARD WITH DIRECT STORY ACTIONS (BOTTOM-RIGHT ABOVE NARRATION) */}
      {!conversationOpen && (
        <MovableTargetHud
          worldId={hud.world}
          target={targetUnit}
          game={target?.visitor.game}
          actor={playerToken?.visitor.game}
          catalog={hud.catalog}
          isPartyMember={targetIsParty}
          isCreature={targetIsCreature}
          onClear={() => {
            hud.setWho(null)
            useDialogue.getState().closeDialogue()
          }}
          onInteraction={approach}
          onTalk={!target?.being && target?.visitor.sheet ? () => approach('talk', () => exploreScene.talk(target)) : undefined}
          onTrade={
            !target?.being && target?.visitor.sheet
              ? (npc) => approach('trade', () => {
                  const m = npc.roles?.merchant
                  enterShop({
                    shopKey: `npc:${npc.id}`,
                    merchantSheet: target.visitor.sheet,
                    title: m?.shopTitle || `${showName(target.visitor.name)}'s Wares`,
                    tableId: m?.tableId || npc.lootTableId || '',
                    staticStock: m?.staticStock,
                    buyRate: m?.buyRate ?? 1,
                    sellRate: m?.sellRate ?? 0.5,
                    intro: m?.intro,
                    backdropImage: m?.backdropImage ?? null,
                    returnTo: 'explore'
                  })
                })
              : undefined
          }
          onInn={
            !target?.being && target?.visitor.sheet
              ? (npc) => approach('room', () => {
                  const inn = npc.roles?.innkeeper
                  openRestModal({
                    label: inn?.innName || `${showName(target.visitor.name)} · Lodging`,
                    allowShort: true,
                    allowLong: true,
                    costGold: inn?.costGold ?? 5,
                    setsRespawn: inn?.setsRespawn ?? true,
                    wellRestedBuff: inn?.wellRestedBuff ?? '',
                    safe: true,
                    map: hud.mapId,
                    placeKey: hud.placeKey
                  })
                })
              : undefined
          }
          onApproach={target ? () => hud.nav?.smartApproach(tokenPoint(target), () => undefined) : undefined}
          onInspect={
            !target?.being && target?.visitor.sheet
              ? () => {
                  hud.setScreenSheet(target.visitor.sheet)
                  hud.setScreen('character')
                }
              : undefined
          }
          onLoot={
            !target?.being && target?.visitor.sheet
              ? () => approach('loot', () =>
                  openLootModal({
                    sourceKind: 'npc',
                    npcSheet: target.visitor.sheet,
                    title: `Fallen · ${showName(target.visitor.name)}`
                  }))
              : undefined
          }
          onEngage={target && !target.being ? () => exploreScene.act(target, hud) : undefined}
        />
      )}

      {/* SCULPTED GAME-NATIVE BOTTOM-LEFT EMBLEMS (ZERO FIGMA PILL TOOLBARS!) */}
      {!conversationOpen && (
        <div
          data-canvas-ui
          className="pointer-events-auto absolute bottom-3 left-3 z-30 flex items-center gap-1.5 select-none"
        >
          {/* Direct Enter Place crest whenever standing at / inside a Place */}
          {!hud.embedded && hud.placeKey && hud.placeName && hud.onEnterPlace && (
            <button
              type="button"
              onClick={() => hud.onEnterPlace?.(hud.placeKey!)}
              title={`Enter ${hud.placeName}`}
              className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-ok/85 px-3 font-display text-[12px] font-bold text-ink shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:text-accent cursor-pointer"
            >
              <DoorOpen className="h-3.5 w-3.5 text-ok" />
              <span className="max-w-[140px] truncate">{hud.placeName}</span>
            </button>
          )}

          {/* Earned Field Command Table emblem (ONLY visible when carrying a `command_table` item + `faction_authority`!) */}
          {!hud.embedded && fieldCommandItem && (
            <button
              type="button"
              onClick={() =>
                enterCommandTable({
                  title: fieldCommandItem.ct.title || String(fieldCommandItem.item.params.label || 'Field Command'),
                  subtitle: fieldCommandItem.ct.subtitle || undefined,
                  factionId: fieldCommandItem.ct.factionId,
                  requiredRank: fieldCommandItem.ct.requiredRank,
                  backdropImage: fieldCommandItem.ct.backdropImage || null,
                  returnTo: 'explore'
                })
              }
              title={fieldCommandItem.ct.title || 'Open Command Table'}
              className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-warn px-3 font-display text-[12px] font-bold text-ink shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:text-warn cursor-pointer"
            >
              <Crown className="h-3.5 w-3.5 text-warn" />
              <span>Command</span>
            </button>
          )}

          {/* Direct Talk crest */}
          {!hud.embedded && (!target?.being || talkToBody) && (
            <button
              type="button"
              onClick={() => approach('talk', () => talkToBody ? void talkToBody() : openConversation(target?.visitor.sheet ?? null, target?.visitor.name ?? null))}
              title={target ? `Speak with ${showName(target.visitor.name)}` : 'Open scene dialogue'}
              className={cn(
                'shell-slate flex h-9 items-center gap-1.5 px-3 font-display text-[12px] font-bold shadow-lg transition-all duration-150 cursor-pointer',
                sessionRunning
                  ? 'border-l-2 border-l-accent text-accent -translate-y-0.5'
                  : 'border-l-2 border-l-accent/70 text-ink hover:-translate-y-0.5 hover:text-accent'
              )}
            >
              <MessageCircle className={cn('h-3.5 w-3.5 text-accent', sessionRunning && 'animate-pulse')} />
              <span className="max-w-[100px] truncate">
                {target ? showName(target.visitor.name) : 'Speak'}
              </span>
            </button>
          )}

          {/* Carved Play Window Emblems (Character, Equipment, Inventory, Classes, Spellbook) */}
          {hud.catalog && hud.tokens.some((t) => t.visitor.game) ? (
            <GameMenu open={hud.screen} onOpen={hud.setScreen} entity={playerEntity} catalog={hud.catalog} />
          ) : sheet ? (
            <button
              type="button"
              onClick={() => {
                hud.setScreenSheet(sheet)
                hud.setScreen('character')
              }}
              title="Character Sheet [C]"
              className="shell-slate flex h-9 items-center px-3 font-display text-[12px] font-semibold text-ink hover:-translate-y-0.5 hover:text-accent cursor-pointer"
            >
              Sheet
            </button>
          ) : null}

          {/* Party Hub emblem */}
          <button
            type="button"
            onClick={() => setPartyOpen((v) => !v)}
            title="Party & Companions [G]"
            className={cn(
              'shell-slate relative flex h-9 w-9 items-center justify-center p-0 shadow-lg transition-all duration-150 cursor-pointer',
              partyOpen
                ? 'border-l-2 border-l-tint-cyan text-tint-cyan -translate-y-0.5'
                : 'text-dim hover:-translate-y-0.5 hover:text-ink'
            )}
          >
            <Users className="h-4 w-4" />
            <span className="pointer-events-none absolute -bottom-0.5 right-0.5 font-data text-[8.5px] font-extrabold text-tint-cyan">
              {party.length}
            </span>
          </button>

          {/* Pitch Camp / Rest emblem (lets the party rest anywhere in the world!) */}
          <button
            type="button"
            onClick={() =>
              openRestModal({
                label: hud.placeName
                  ? `Camp · ${hud.placeName}`
                  : hud.regionName
                    ? `Camp · ${hud.regionName}`
                    : 'Make Camp',
                allowShort: true,
                allowLong: true,
                costGold: 0,
                setsRespawn: hud.zoneSetsRespawn ?? true,
                wellRestedBuff: hud.zoneWellRestedBuff ?? '',
                safe: Boolean(hud.zoneSafe),
                map: hud.mapId,
                placeKey: hud.placeKey,
                at: playerToken?.at
              })
            }
            title="Make Camp / Rest"
            className="shell-slate flex h-9 w-9 items-center justify-center p-0 text-accent/85 shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:text-accent cursor-pointer"
          >
            <Flame className="h-4 w-4" />
          </button>

          {party.length > 1 && (
            <button
              type="button"
              onClick={() => updateSettings({ partyTravelMode: partyTravelMode === 'crest' ? 'group' : 'crest' })}
              title={
                partyTravelMode === 'crest'
                  ? 'Party Travel: Single Crest (click to walk as following group)'
                  : 'Party Travel: Following Group (click to fold into single crest)'
              }
              className={cn(
                'shell-slate flex h-9 w-9 items-center justify-center p-0 shadow-lg transition-all duration-150 cursor-pointer',
                partyTravelMode === 'group'
                  ? 'border-l-2 border-l-tint-cyan text-tint-cyan -translate-y-0.5'
                  : 'text-dim hover:-translate-y-0.5 hover:text-ink'
              )}
            >
              <Layers className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* TOP-RIGHT MAP CAMERA CONTROLS (TUCKED CLEANLY BELOW CELESTIAL CLOCK) */}
      {!conversationOpen && (
        <div
          data-canvas-ui
          className={cn(
            'pointer-events-none absolute top-14 z-20 flex flex-col items-end gap-1.5 transition-all duration-300 ease-out select-none [&>*]:pointer-events-auto',
            hud.placeKey ? 'right-[360px]' : 'right-3'
          )}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => focusSheet(hud.screenSheet ?? hud.player)}
              title="Focus camera on character [Space / Home]"
              className="shell-slate flex h-7 w-7 items-center justify-center p-0 text-dim shadow-md hover:text-ink cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ cameraFollow: !cameraFollow })}
              title={cameraFollow ? 'Camera Follow: ON (click for free camera)' : 'Camera Follow: OFF (free camera — click to follow)'}
              className={cn(
                'shell-slate flex h-7 w-7 items-center justify-center p-0 shadow-md cursor-pointer',
                cameraFollow ? 'border-l-2 border-l-accent text-accent' : 'text-faint hover:text-ink'
              )}
            >
              <Navigation className="h-3.5 w-3.5" />
            </button>
          </div>
          {hud.exitInterior ? (
            <button type="button" className="shell-slate flex items-center gap-2 px-3 py-1 text-ink" onClick={hud.exitInterior}>
              <DoorOpen className="h-4 w-4" />Leave interior
            </button>
          ) : (
            <VoyageBar deckWalk={hud.deckWalk} world={hud.world} mapId={hud.mapId} />
          )}
          {hud.overview}
        </div>
      )}

      <PartyHub
        open={partyOpen && !conversationOpen}
        world={hud.world}
        saveId={hud.saveId}
        mapId={hud.mapId}
        placeKey={hud.placeKey}
        player={hud.player}
        partyIds={hud.partyIds}
        tokens={hud.tokens}
        catalog={hud.catalog}
        roundSeconds={hud.roundSeconds}
        tileWidth={hud.tileWidth}
        tileFeet={hud.tileFeet}
        onInspect={(inspectedSheet) => {
          hud.setScreenSheet(inspectedSheet)
          hud.setScreen('character')
        }}
        onClose={() => setPartyOpen(false)}
      />

      {/* TOP OF THE STAGE: THE NARRATION, AND BELOW IT (NEVER OVER IT) THE NOTE OF WORK BEHIND THE STAGE */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center">
        {!conversationOpen && (
          <AgentNarrationStream
            sessionId={narrationSessionId}
            worldId={hud.world}
            saveId={hud.saveId}
            playerSheet={hud.player}
            playerName={playerName}
            placeKey={hud.placeKey}
            className="relative w-full"
          />
        )}
        {!veiled && <StageWorkNote items={stageWork} className="mt-1" />}
      </div>

      {!hud.embedded && (
        <PlayerChatOverlay
          worldId={hud.world}
          saveId={hud.saveId}
          mapId={hud.mapId}
          playerSheet={hud.player}
          playerName={playerName}
          playerImage={playerImage}
          partyIds={hud.partyIds}
          targetSheet={target?.visitor.sheet ?? null}
          targetName={target?.visitor.name ?? null}
          targetImage={target?.visitor.image ?? null}
          tokens={hud.tokens}
          catalog={hud.catalog}
          tileWidth={hud.tileWidth}
          tileFeet={hud.tileFeet}
          placeKey={hud.placeKey}
          placeName={hud.placeName}
          placeDescription={hud.placeDescription}
          backdropImage={hud.backdropImage}
          dayPhase={hud.dayPhase}
          clockLabel={hud.clockLabel}
          hideLauncher
          onInspect={(inspectedSheet) => {
            hud.setScreenSheet(inspectedSheet)
            hud.setScreen('character')
          }}
          onEngage={target && !target.being ? () => exploreScene.act(target, hud) : undefined}
        />
      )}

      {hud.time && !conversationOpen && (
        <ClockHud
          view={hud.time}
          controls={hud.clock}
          offsetRight={Boolean(hud.placeKey)}
        />
      )}

      {/* UNIFIED COMPACT PLAYABLE CARD HAND (ABILITIES + ITEMS + STORY DECK) */}
      {!conversationOpen && (
        <PlayCardHand
          visitor={playerToken?.visitor ?? hud.actor?.visitor ?? null}
          catalog={hud.catalog}
          deckHand={hud.cardHand}
        />
      )}

      {hud.placeCard}
    </>
  )
}

export const exploreScene: PlayScene = {
  Screen: ExploreScreen,
  talk: (target) => {
    const fallback = () =>
      useDialogue.getState().startDialogue(defaultDialogueTree(target.visitor.sheet, target.visitor.name), target.visitor.name)
    const ref = target.visitor.sheet ? splitNpcRef(target.visitor.sheet) : null
    if (!ref) {
      fallback()
      return
    }
    void engine('npcs.get', { id: ref.id, world: ref.world, layer: 'play' })
      .then((npc) => {
        if (npc && hasStoryboardBinding(npc)) {
          void runPlayStoryboard({
            world: ref.world,
            title: npc.title || target.visitor.name,
            binding: {
              storyboardId: npc.storyboardId,
              subInputs: npc.subInputs,
              graph: npc.graph
            },
            caster: { sheet: target.visitor.sheet },
            onSaveInline: (next) => {
              void engine('npcs.save', {
                world: ref.world,
                previousId: npc.id,
                npc: { ...npc, graph: next }
              }).catch(failed('Could not save NPC Storyboard'))
            }
          })
          return
        }
        fallback()
      })
      .catch(() => fallback())
  },
  act: engage,
  walked: (hud, sheet, feet) => {
    const t = hud.tokens.find((x) => x.visitor.sheet === sheet)
    if (!t) return
    const speedStat = useGameState.getState().timeDef?.speedStat ?? ''
    const speed = (speedStat ? recordStat(t.visitor.game, hud.catalog, speedStat) : null) ?? 30
    if (speed > 0) hud.clock?.pass((feet / speed) * hud.roundSeconds, 'walk')
  },
  startBattle: () => battleScene
}
