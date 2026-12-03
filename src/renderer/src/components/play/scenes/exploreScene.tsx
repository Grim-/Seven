import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { Classes, Progression, recordHealth, recordStat } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { defaultDialogueTree } from '@shared/game/dialogue'
import type { MapToken } from '../../maps/TokenLayer'
import { buffChips } from '../battle/buffChips'
import { useDialogue } from '../dialogue/dialogueStore'
import { useGameState } from '../state/gameStateStore'
import { findGameplaySession } from '../gameplaySession'
import { useSessions } from '../../../store/sessions'
import { isTypingTarget } from '../../../store/keybinds'
import { HudButton } from '../../../game/ui'
import {
  AgentNarrationStream,
  CanvasActionBar,
  MovablePartyHud,
  MovableTargetHud,
  PartyHub,
  PlayerChatOverlay,
  SpeechBubbleOverlay,
  type PartyPlateEntry,
  type UnitCardData
} from '../hud'
import { ClockHud } from '../hud/ClockHud'
import { GameMenu } from '../screens'
import type { PlayHud, PlayScene } from './PlayScene'
import { battleScene } from './battleScene'

function gameSubtitleOf(visitor: MapToken['visitor'], catalog: Catalog | null): string | null {
  if (!visitor.game || !catalog) return null
  const ent = GameEntity.fromRecord(visitor.game, catalog)
  const level = ent.comp(Progression)?.level ?? null
  const cls =
    ent
      .comp(Classes)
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
  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, hud.world, hud.saveId)
  const narrationSessionId = gameplaySession?.id ?? null
  const conversationOpen = useDialogue((s) => s.conversationOpen || Boolean(s.activeNode))
  const target = hud.target && hud.target.visitor.sheet !== hud.player ? hud.target : null
  const playerToken = hud.player ? (hud.tokens.find((t) => t.visitor.sheet === hud.player) ?? null) : null
  const playerName = playerToken?.visitor.name ?? hud.player ?? 'Player'
  const playerImage = playerToken?.visitor.image ?? null
  const sheet = hud.screenSheet ?? hud.player
  const party = partyEntriesOf(hud)
  const targetUnit = target ? targetOf(target, hud) : null

  // Hotkey `G` toggles Party Hub when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e)) return
      if (e.code === 'KeyG') {
        e.preventDefault()
        setPartyOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <SpeechBubbleOverlay tokens={hud.tokens} camera={hud.camera} />

      {/* INDEPENDENT MOVABLE & LOCKABLE PARTY & TARGET PLATES */}
      <MovablePartyHud
        party={party}
        catalog={hud.catalog}
        onSelect={(s) => hud.setScreenSheet(s)}
        onInspect={(s) => {
          hud.setScreenSheet(s)
          hud.setScreen('character')
        }}
      />

      <MovableTargetHud
        target={targetUnit}
        game={target?.visitor.game}
        catalog={hud.catalog}
        onClear={() => {
          hud.setWho(null)
          useDialogue.getState().closeDialogue()
        }}
        onTalk={target?.visitor.sheet ? () => exploreScene.talk(target) : undefined}
        onApproach={target ? () => hud.nav?.smartApproach(target.at, () => undefined) : undefined}
        onInspect={
          target?.visitor.sheet
            ? () => {
                hud.setScreenSheet(target.visitor.sheet)
                hud.setScreen('character')
              }
            : undefined
        }
        onEngage={target ? () => exploreScene.act(target, hud) : undefined}
      />

      {/* OUT-OF-THE-WAY BOTTOM-LEFT CORNER CHARACTER / INVENTORY / SPELLBOOK / PARTY DOCK */}
      {!conversationOpen && (
        <div className="pointer-events-auto absolute bottom-12 left-3 z-25 flex items-center gap-1">
          {hud.catalog && hud.tokens.some((t) => t.visitor.game) ? (
            <GameMenu open={hud.screen} onOpen={hud.setScreen} />
          ) : sheet ? (
            <button
              type="button"
              onClick={() => {
                hud.setScreenSheet(sheet)
                hud.setScreen('character')
              }}
              title="Character Sheet [C]"
              className="flex h-8 items-center gap-1.5 border border-line/60 tone-panel-95 px-2.5 font-ui text-[10.5px] font-bold text-ink shadow-panel hover:border-accent hover:text-accent cursor-pointer"
            >
              <span className="font-data text-[9px] text-accent">C</span>
              <span>Sheet</span>
            </button>
          ) : null}

          <HudButton
            icon={<Users className="h-3.5 w-3.5" />}
            label={`Party (${party.length})`}
            keyHint="G"
            active={partyOpen}
            onClick={() => setPartyOpen((v) => !v)}
          />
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

      {!conversationOpen && (
        <AgentNarrationStream
          sessionId={narrationSessionId}
          worldId={hud.world}
          saveId={hud.saveId}
          playerSheet={hud.player}
          playerName={playerName}
          placeKey={hud.placeKey}
          className="absolute bottom-3 right-3 z-25"
        />
      )}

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
          onInspect={(inspectedSheet) => {
            hud.setScreenSheet(inspectedSheet)
            hud.setScreen('character')
          }}
          onEngage={target ? () => exploreScene.act(target, hud) : undefined}
        />
      )}

      {hud.time && (
        <ClockHud
          view={hud.time}
          controls={hud.clock}
          offsetRight={Boolean(hud.placeKey)}
        />
      )}

      {/* FIXED-SIZE SQUARE CRPG ACTION BAR (PAGING + RESIZABLE SECTIONS) */}
      <CanvasActionBar
        barId="explore"
        visitor={playerToken?.visitor ?? hud.actor?.visitor ?? null}
        catalog={hud.catalog}
        defaultDock="bottom"
        defaultConfig={{ rows: 2, sectionCols: [2, 8, 2], slotSize: 'standard' }}
      />

      {hud.placeCard}
      {hud.cardHand}
    </>
  )
}

export const exploreScene: PlayScene = {
  Screen: ExploreScreen,
  talk: (target) => useDialogue.getState().startDialogue(defaultDialogueTree(target.visitor.sheet, target.visitor.name), target.visitor.name),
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
