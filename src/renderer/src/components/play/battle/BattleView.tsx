import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  BedDouble,
  Bot,
  ChevronRight,
  Coins,
  Flag,
  FolderOpen,
  MessageSquare,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  X
} from 'lucide-react'
import {
  actionHasGroup,
  Equipment,
  Inventory,
  Item,
  recordStat,
  resourcesOf,
  type Ability
} from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { combatParleyDialogueTree } from '@shared/game/dialogue'
import { HARM, HELP } from '@shared/game/effectGroups'
import type { GameSave } from '@shared/game/save'
import type { BattleState, Combatant } from '@shared/game/state/BattleStateMachine'
import type { MapToken } from '../../maps/TokenLayer'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useSessions } from '../../../store/sessions'
import { toast } from '../../../store/toasts'
import { useDialogue } from '../dialogue/dialogueStore'
import { sendParleyToChat } from '../parleyBridge'
import { findGameplaySession } from '../gameplaySession'
import { AgentNarrationStream, PlayCardHand, PlayerChatOverlay } from '../hud'
import { GameScreens } from '../screens'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'
import { abilityBlockReason, canSpendTurnCost, runAbilityUse, runItemUse, turnCostDeniedReason } from '../state/combatGate'
import { useGameState } from '../state/gameStateStore'
import { useWorldSaves } from '../useSaves'
import {
  isTargetValidForSide,
  resolveCleaveIdsInBattle,
  useTargeting,
  type CombatAlliance
} from '../targeting/targetingStore'
import { TargetingConfirmBar } from '../targeting/TargetingConfirmBar'
import { buffChips } from './buffChips'
import { BattleStage2D } from './BattleStage2D'
import type { BattleDayPhase, BattleStageRendererProps, StageCombatant, StageImpactCue } from './BattleStageTypes'
import { SheetPortrait } from '../../data/SheetPortrait'
import { itemName } from '../screens/itemTip'

type BattleDrawer = 'none' | 'log' | 'chat'

export interface BattleViewProps {
  world: string
  saveId: string | null
  save?: GameSave | null
  mapId: string
  embedded?: boolean
  battle: BattleState
  tokens: MapToken[]
  catalog: Catalog | null
  roundSeconds: number
  player: string | null
  fallbackBackdropImage?: string | null
  placeDescription?: string | null
  dayPhase?: BattleDayPhase
  clockLabel?: string | null
  onGoMap?: (mapId: string) => void
  /** Pluggable stage renderer (`BattleStage2D` by default; `BattleStage3D` later). */
  StageRenderer?: ComponentType<BattleStageRendererProps>
}

function sideOf(c: Combatant): CombatAlliance {
  if (c.isPlayer) return 'party'
  if (c.isAlly) return 'ally'
  return 'hostile'
}

/**
 * Dedicated full-viewport Turn-Based Battle View.
 * Completely replaces ExploreView while combat is active (zero exploration map underneath),
 * renders opposing formation groups over a contextual diorama stage, and supports explicit
 * zero-surprise targeting, per-party Auto-AI, and collapsible Log/Narrator drawers.
 */
export function BattleView({
  world,
  saveId,
  save = null,
  embedded = false,
  battle,
  tokens,
  catalog,
  roundSeconds,
  player,
  fallbackBackdropImage = null,
  placeDescription = null,
  dayPhase = 'day',
  clockLabel = null,
  onGoMap,
  StageRenderer = BattleStage2D
}: BattleViewProps) {
  const endTurn = useGameState((s) => s.endTurn)
  const endBattle = useGameState((s) => s.endBattle)
  const claimVictory = useGameState((s) => s.claimVictory)
  const retryBattle = useGameState((s) => s.retryBattle)
  const wakeAtRestPoint = useGameState((s) => s.wakeAtRestPoint)
  const retreatFromBattle = useGameState((s) => s.retreatFromBattle)
  const acceptDefeat = useGameState((s) => s.acceptDefeat)
  const executeAiTurn = useGameState((s) => s.executeAiTurn)
  const useAbilityTargets = useGameState((s) => s.useAbilityTargets)
  const autoAiIds = useGameState((s) => s.autoAiIds)
  const toggleAutoAi = useGameState((s) => s.toggleAutoAi)
  const worldSaves = useWorldSaves(world)
  const [showLoadSave, setShowLoadSave] = useState(false)
  const [resolving, setResolving] = useState(false)

  const aiTurnDelayMs = useGameplaySettings((s) => s.settings.aiTurnDelayMs)
  const endTurnDisplay = useGameplaySettings((s) => s.settings.keybinds.endTurn?.display ?? 'Space')
  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, world, saveId)
  const narrationSessionId = gameplaySession?.id ?? null

  const targeting = useTargeting((s) => s.session)
  const pickTarget = useTargeting((s) => s.pickTarget)
  const setHovered = useTargeting((s) => s.setHovered)
  const popLast = useTargeting((s) => s.popLast)
  const cancelTargeting = useTargeting((s) => s.cancel)

  const [drawer, setDrawer] = useState<BattleDrawer>('none')
  const [lockedTargetId, setLockedTargetId] = useState<string | null>(null)
  const [inspectSheet, setInspectSheet] = useState<string | null>(null)
  const [showIntro, setShowIntro] = useState(true)
  const [activeCues, setActiveCues] = useState<StageImpactCue[]>([])
  const [activeBanner, setActiveBanner] = useState<{ actorName: string; abilityName: string; text: string } | null>(null)

  const aiTurnRef = useRef<string | null>(null)
  const seenLogIdRef = useRef<string | null>(battle.logs[battle.logs.length - 1]?.id ?? null)
  const logBottomRef = useRef<HTMLDivElement>(null)

  // Brief encounter entrance banner so the Explore -> Battle mode switch is unmistakable
  useEffect(() => {
    setShowIntro(true)
    const timer = window.setTimeout(() => setShowIntro(false), 520)
    return () => window.clearTimeout(timer)
  }, [battle.id])

  // Build stage combatant view models
  const { partySide, hostileSide, byId } = useMemo(() => {
    const activeId = battle.queue[battle.activeTurnIndex]?.id ?? null
    const autoSet = new Set(autoAiIds)
    const party: StageCombatant[] = []
    const hostiles: StageCombatant[] = []
    const map = new Map<string, StageCombatant>()

    for (const c of battle.queue) {
      const tok = tokens.find((t) => (c.sheet && t.visitor.sheet === c.sheet) || t.visitor.token === c.id)
      const ent = tok?.visitor.game && catalog ? GameEntity.fromRecord(tok.visitor.game, catalog) : null
      const allRes = ent ? resourcesOf(ent).filter((r) => r.stat !== 'health' && r.stat !== 'hp') : []
      const side = sideOf(c)
      const unit: StageCombatant = {
        id: c.id,
        name: c.name,
        sheet: c.sheet,
        image: c.image ?? tok?.visitor.image ?? null,
        side,
        hp: c.hp,
        ac: c.ac,
        initiative: c.initiative,
        isActive: activeId === c.id,
        isDead: c.hp.cur <= 0,
        isAutoAi: side === 'party' && autoSet.has(c.id),
        conditions: tok?.visitor.game ? buffChips(tok.visitor.game, catalog, roundSeconds) : [],
        resources: allRes.map((r) => ({
          id: r.stat,
          label: r.label,
          current: Math.round(r.current),
          max: Math.round(r.max),
          colour: r.colour
        })),
        faction: c.faction ?? null
      }
      map.set(unit.id, unit)
      if (side === 'hostile') hostiles.push(unit)
      else party.push(unit)
    }
    return { partySide: party, hostileSide: hostiles, byId: map }
  }, [battle.queue, battle.activeTurnIndex, tokens, catalog, roundSeconds, autoAiIds])

  const activeCombatant = battle.queue[battle.activeTurnIndex] ?? null
  const activeUnit = activeCombatant ? (byId.get(activeCombatant.id) ?? null) : null
  const isManualPartyTurn =
    battle.status === 'active' && Boolean(activeUnit && activeUnit.side === 'party' && !activeUnit.isAutoAi)

  // Never auto-select targets for the player — only clear selection if the chosen target dies or leaves
  useEffect(() => {
    if (!lockedTargetId) return
    const unit = byId.get(lockedTargetId)
    if (!unit || unit.isDead) setLockedTargetId(null)
  }, [byId, lockedTargetId])

  // Clear targeting when turn passes away from manual party control
  useEffect(() => {
    if (!isManualPartyTurn && targeting) cancelTargeting()
  }, [isManualPartyTurn, activeCombatant?.id, targeting, cancelTargeting])

  // Drive impact animations + callout banner whenever a new combat log entry arrives
  useEffect(() => {
    const latest = battle.logs[battle.logs.length - 1]
    if (!latest || latest.id === seenLogIdRef.current) return
    seenLogIdRef.current = latest.id

    if (latest.impacts?.length) {
      const cues: StageImpactCue[] = latest.impacts.map((imp, idx) => ({
        id: `${latest.id}:${idx}`,
        actorId: latest.actorId,
        abilityName: latest.abilityName ?? latest.type,
        targetId: imp.targetId,
        kind: imp.kind,
        amount: imp.amount,
        crit: imp.crit,
        label: imp.label
      }))
      setActiveCues(cues)
      setActiveBanner({
        actorName: latest.actorName,
        abilityName: latest.abilityName ?? 'Action',
        text: latest.text
      })
      const t = window.setTimeout(() => {
        setActiveCues([])
        setActiveBanner(null)
      }, 1150)
      return () => window.clearTimeout(t)
    }
    if (latest.type === 'parley' || latest.type === 'attack') {
      setActiveBanner({
        actorName: latest.actorName,
        abilityName: latest.abilityName ?? latest.type,
        text: latest.text
      })
      const t = window.setTimeout(() => setActiveBanner(null), 1150)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [battle.logs])

  useEffect(() => {
    if (drawer === 'log') logBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [battle.logs.length, drawer])

  // Engine-driven AI turns (for hostiles, non-party allies, AND Auto-AI-enabled party members)
  useEffect(() => {
    if (battle.status !== 'active' || !activeUnit) {
      aiTurnRef.current = null
      return
    }
    const shouldRunAi = activeUnit.side !== 'party' || activeUnit.isAutoAi
    if (!shouldRunAi) {
      aiTurnRef.current = null
      return
    }

    const turnKey = `${battle.id}:${battle.round}:${battle.activeTurnIndex}`
    if (aiTurnRef.current === turnKey) return

    const delay = Math.max(450, aiTurnDelayMs)
    const timer = window.setTimeout(() => {
      if (aiTurnRef.current === turnKey) return
      aiTurnRef.current = turnKey
      void executeAiTurn(activeUnit.side === 'party')
    }, delay)

    return () => window.clearTimeout(timer)
  }, [battle.id, battle.status, battle.round, battle.activeTurnIndex, activeUnit, aiTurnDelayMs, executeAiTurn])

  // Active party member's token and GameEntity
  const activeToken = useMemo(() => {
    if (!activeCombatant) return null
    return (
      tokens.find(
        (t) => (activeCombatant.sheet && t.visitor.sheet === activeCombatant.sheet) || t.visitor.token === activeCombatant.id
      ) ?? null
    )
  }, [activeCombatant, tokens])

  const activeEntity = useMemo(() => {
    if (!activeToken?.visitor.game || !catalog) return null
    return GameEntity.fromRecord(activeToken.visitor.game, catalog)
  }, [activeToken?.visitor.game, catalog])

  // Compute valid targets & live preview IDs for current targeting session
  const { validTargetIds, previewIds } = useMemo(() => {
    const valid = new Set<string>()
    if (!targeting || !activeUnit) return { validTargetIds: valid, previewIds: [] as string[] }

    const allUnits = [...partySide, ...hostileSide]
    for (const u of allUnits) {
      if (u.isDead) continue
      if (isTargetValidForSide(activeUnit.side, u.side, targeting.spec.side)) {
        valid.add(u.id)
      }
    }

    if (targeting.spec.mode === 'group') {
      return { validTargetIds: valid, previewIds: [...valid] }
    }
    if (targeting.spec.mode === 'cleave' && targeting.hoveredId && valid.has(targeting.hoveredId)) {
      const hoveredUnit = byId.get(targeting.hoveredId)
      const groupList = hoveredUnit?.side === 'hostile' ? hostileSide : partySide
      const orderedLiving = groupList.filter((u) => !u.isDead && valid.has(u.id)).map((u) => u.id)
      return {
        validTargetIds: valid,
        previewIds: resolveCleaveIdsInBattle(orderedLiving, targeting.hoveredId, targeting.spec.count)
      }
    }
    if (targeting.spec.mode === 'single' && targeting.hoveredId && valid.has(targeting.hoveredId)) {
      return { validTargetIds: valid, previewIds: [targeting.hoveredId] }
    }
    return { validTargetIds: valid, previewIds: [] as string[] }
  }, [targeting, activeUnit, partySide, hostileSide, byId])

  const findActiveItem = useCallback(
    (uidOrId: string): Item | null => {
      if (!activeEntity) return null
      const bag = activeEntity.comp(Inventory)?.items ?? []
      const worn = activeEntity.comp(Equipment)?.comps.filter((c): c is Item => c instanceof Item) ?? []
      return [...bag, ...worn].find((i) => i.uid === uidOrId || i.id === uidOrId) ?? null
    },
    [activeEntity]
  )

  const fireConfirmedTargets = useCallback(
    (targetIds: string[]) => {
      if (!targeting || !targetIds.length) return
      if (targeting.kind === 'item') {
        const targetUnit = byId.get(targetIds[0])
        const item = findActiveItem(targeting.abilityUid)
        if (!targetUnit || !item || !activeCombatant?.sheet) return
        runItemUse({
          sheet: activeCombatant.sheet,
          item,
          target: targetUnit.sheet ? { sheet: targetUnit.sheet } : { creature: targetUnit.id },
          label: targeting.abilityLabel,
          world,
          battle
        })
        return
      }
      void useAbilityTargets(targeting.abilityUid, targetIds, targeting.abilityLabel)
    },
    [targeting, byId, findActiveItem, activeCombatant?.sheet, world, battle, useAbilityTargets]
  )

  const handleSelectCombatant = useCallback(
    (id: string) => {
      const unit = byId.get(id)
      if (!unit || unit.isDead) return

      if (targeting) {
        if (!validTargetIds.has(id)) {
          return
        }
        if (targeting.kind === 'item') {
          fireConfirmedTargets([id])
          cancelTargeting()
          return
        }
        if (targeting.spec.mode === 'multi') {
          pickTarget(id)
          return
        }
        if (targeting.spec.mode === 'cleave') {
          const groupList = unit.side === 'hostile' ? hostileSide : partySide
          const orderedLiving = groupList.filter((u) => !u.isDead && validTargetIds.has(u.id)).map((u) => u.id)
          const hitIds = resolveCleaveIdsInBattle(orderedLiving, id, targeting.spec.count)
          if (hitIds.length) {
            void useAbilityTargets(targeting.abilityUid, hitIds, targeting.abilityLabel)
            cancelTargeting()
          }
          return
        }
        if (targeting.spec.mode === 'group') {
          const ids = [...validTargetIds]
          if (ids.length) {
            void useAbilityTargets(targeting.abilityUid, ids, targeting.abilityLabel)
            cancelTargeting()
          }
          return
        }
        // Single target pick
        void useAbilityTargets(targeting.abilityUid, [id], targeting.abilityLabel)
        cancelTargeting()
        return
      }

      // Manual target selection (clicking any living combatant selects/toggles them — never auto-selected)
      setLockedTargetId((prev) => (prev === id ? null : id))
    },
    [byId, targeting, validTargetIds, fireConfirmedTargets, pickTarget, hostileSide, partySide, useAbilityTargets, cancelTargeting]
  )

  const triggerAbility = (ability: Ability) => {
    if (!isManualPartyTurn || !activeCombatant?.sheet || !activeUnit) return
    const blocked = abilityBlockReason({
      battle,
      sheet: activeCombatant.sheet,
      entity: activeEntity,
      ability,
      catalog
    })
    if (blocked) {
      toast.info(String(ability.params.label || ability.id), blocked)
      return
    }

    const spec = ability.targeting()
    const selectedUnit = lockedTargetId ? (byId.get(lockedTargetId) ?? null) : null
    const selectedIsValid = Boolean(
      selectedUnit && !selectedUnit.isDead && isTargetValidForSide(activeUnit.side, selectedUnit.side, spec.side)
    )

    // Zero-extra-click cast: if the player manually selected a valid target for this single-target ability, fire immediately
    if (spec.mode === 'single' && selectedIsValid && selectedUnit) {
      cancelTargeting()
      runAbilityUse({
        sheet: activeCombatant.sheet,
        entity: activeEntity,
        ability,
        target: selectedUnit.sheet ? { sheet: selectedUnit.sheet } : { creature: selectedUnit.id },
        world,
        battle,
        distance: 0
      })
      return
    }

    // Self abilities cast immediately; otherwise enter explicit Target Selection highlighting ONLY valid targets
    runAbilityUse({
      sheet: activeCombatant.sheet,
      entity: activeEntity,
      ability,
      world,
      battle,
      distance: 0
    })
  }

  const triggerItem = (item: Item) => {
    if (!isManualPartyTurn || !activeCombatant?.sheet || !activeUnit) return
    const cost = String(item.params.action || 'action')
    if (!canSpendTurnCost(battle, activeCombatant.sheet, cost)) {
      toast.info('Turn Economy', turnCostDeniedReason(battle, activeCombatant.sheet, cost))
      return
    }
    const harmful = actionHasGroup(item, HARM)
    const helpful = actionHasGroup(item, HELP)
    const side: 'enemy' | 'ally' | 'any' = harmful ? 'enemy' : helpful ? 'ally' : 'any'
    const label = itemName(item, catalog)

    const selectedUnit = lockedTargetId ? (byId.get(lockedTargetId) ?? null) : null
    const selectedIsValid = Boolean(
      selectedUnit && !selectedUnit.isDead && isTargetValidForSide(activeUnit.side, selectedUnit.side, side)
    )

    if (selectedIsValid && selectedUnit) {
      cancelTargeting()
      runItemUse({
        sheet: activeCombatant.sheet,
        item,
        target: selectedUnit.sheet ? { sheet: selectedUnit.sheet } : { creature: selectedUnit.id },
        label,
        world,
        battle
      })
      return
    }

    // Helpful/self items with only 1 living party member apply cleanly to self without extra clicks
    const livingAllies = partySide.filter((u) => !u.isDead)
    if (!harmful && livingAllies.length <= 1) {
      runItemUse({
        sheet: activeCombatant.sheet,
        item,
        target: { sheet: activeCombatant.sheet },
        label,
        world,
        battle
      })
      return
    }

    // Otherwise enter explicit target selection highlighting only valid targets for this item
    const hasValid = [...partySide, ...hostileSide].some(
      (u) => !u.isDead && isTargetValidForSide(activeUnit.side, u.side, side)
    )
    if (!hasValid) {
      toast.info(label, side === 'enemy' ? 'No valid hostile targets' : 'No valid targets')
      return
    }
    useTargeting.getState().start({
      kind: 'item',
      actorSheet: activeCombatant.sheet,
      abilityUid: item.uid,
      abilityId: item.id,
      abilityLabel: label,
      spec: { mode: 'single', side, count: 1, allowRepeat: false, areaRadius: 0 },
      range: 0,
      cost
    })
  }

  const openParley = () => {
    const locked = lockedTargetId ? byId.get(lockedTargetId) : null
    const target = locked && locked.side === 'hostile' && !locked.isDead ? locked : hostileSide.find((u) => !u.isDead)
    if (!target) {
      toast.info('Parley', 'Select a living hostile combatant to parley.')
      return
    }
    useDialogue.getState().startDialogue(combatParleyDialogueTree(target.id, target.name), target.name)
  }

  // Hotkeys: Tab cycles valid targets (while targeting) or living hostiles (idle); Esc clears selection/drawer; Space ends turn
  useEffect(() => {
    if (battle.status !== 'active') return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return

      if (e.code === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (targeting) {
          const validList = [...validTargetIds]
          if (!validList.length) return
          e.preventDefault()
          const idx = targeting.hoveredId ? validList.indexOf(targeting.hoveredId) : -1
          setHovered(validList[(idx + 1) % validList.length])
          return
        }
        const living = hostileSide.filter((u) => !u.isDead)
        if (!living.length) return
        e.preventDefault()
        const idx = living.findIndex((u) => u.id === lockedTargetId)
        setLockedTargetId(living[(idx + 1) % living.length].id)
        return
      }

      if (e.key === 'Escape' && !targeting) {
        if (drawer !== 'none') {
          e.preventDefault()
          setDrawer('none')
          return
        }
        if (lockedTargetId) {
          e.preventDefault()
          setLockedTargetId(null)
          return
        }
      }

      const endTurnCode = useGameplaySettings.getState().settings.keybinds.endTurn?.code ?? 'Space'
      if (e.code === endTurnCode && !e.repeat && isManualPartyTurn && !targeting) {
        e.preventDefault()
        void endTurn()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [battle.status, hostileSide, lockedTargetId, isManualPartyTurn, targeting, validTargetIds, setHovered, drawer, endTurn])

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui select-none"
      onContextMenu={(e) => {
        if (!targeting) return
        e.preventDefault()
        popLast()
      }}
    >
      {/* ENCOUNTER MODE TRANSITION BANNER */}
      {showIntro && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-scrim/75 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-1 border-y-2 border-accent tone-panel-95 px-12 py-4 shadow-2xl">
            <span className="font-label text-[10px] font-extrabold caps-10 text-accent">ENCOUNTER</span>
            <span className="font-display text-[22px] font-bold text-ink">
              {battle.placeName ? `Battle at ${battle.placeName}` : 'Battle Engaged'}
            </span>
          </div>
        </div>
      )}

      {/* TOP BAR: ROUND + PLACE + INITIATIVE STRIP + PARLEY / FLEE */}
      <header className="relative z-20 flex h-12 shrink-0 items-center gap-3 border-b border-line/60 tone-panel-95 px-4">
        <div className="flex items-center gap-2 shrink-0">
          <span className="flex items-center gap-1.5 border border-accent/70 bg-accent/15 px-2.5 py-1 text-[11px] font-extrabold text-accent">
            <Swords className="h-3.5 w-3.5" />
            <span>ROUND {battle.round}</span>
          </span>
          {battle.placeName && (
            <span className="hidden text-[12px] font-semibold text-dim md:inline">{battle.placeName}</span>
          )}
        </div>

        {/* INITIATIVE ORDER STRIP */}
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1">
          {battle.queue.map((c, idx) => {
            const isActive = idx === battle.activeTurnIndex
            const isDead = c.hp.cur <= 0
            const friendly = c.isPlayer || c.isAlly
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectCombatant(c.id)}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 border px-2 py-0.5 text-[10px] transition-all cursor-pointer',
                  isDead
                    ? 'border-line/20 tone-well-40 text-faint line-through opacity-40'
                    : isActive
                      ? friendly
                        ? 'border-tint-cyan bg-tint-cyan/20 font-bold text-ink'
                        : 'border-alert bg-alert/20 font-bold text-alert'
                      : lockedTargetId === c.id
                        ? 'border-alert/70 bg-alert/10 text-ink'
                        : 'border-line/40 tone-well-70 text-dim hover:border-line hover:text-ink'
                )}
              >
                <span className={cn('h-1.5 w-1.5 shrink-0', friendly ? 'bg-tint-cyan' : 'bg-alert')} />
                <span className="max-w-[92px] truncate">{c.name}</span>
                <span className="font-data text-[9px] text-faint">{c.initiative}</span>
              </button>
            )
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {battle.status === 'active' && (
            <>
              <button
                type="button"
                onClick={openParley}
                disabled={!isManualPartyTurn || battle.economy.actionUsed}
                title="Negotiate truce or recruit a hostile combatant (uses Action)"
                className={cn(
                  'flex items-center gap-1 border px-2.5 py-1 text-[10.5px] font-bold transition-colors',
                  isManualPartyTurn && !battle.economy.actionUsed
                    ? 'border-tint-purple/60 bg-tint-purple/10 text-tint-purple hover:bg-tint-purple/20 cursor-pointer'
                    : 'border-line/30 tone-well-50 text-faint cursor-not-allowed opacity-50'
                )}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Parley</span>
              </button>
              <button
                type="button"
                onClick={() => void endBattle('flee')}
                disabled={!isManualPartyTurn}
                title="Withdraw the party from combat"
                className={cn(
                  'flex items-center gap-1 border px-2.5 py-1 text-[10.5px] font-bold transition-colors',
                  isManualPartyTurn
                    ? 'border-line/50 tone-well-80 text-dim hover:border-alert hover:text-alert cursor-pointer'
                    : 'border-line/30 tone-well-50 text-faint cursor-not-allowed opacity-50'
                )}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Flee</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* CENTER FORMATION STAGE (SWAPPABLE 2D / FUTURE 3D RENDERER) */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <StageRenderer
          battle={battle}
          partySide={partySide}
          hostileSide={hostileSide}
          lockedTargetId={lockedTargetId}
          pickedIds={targeting?.selectedIds ?? []}
          previewIds={previewIds}
          validTargetIds={validTargetIds}
          targetingActive={Boolean(targeting)}
          targetingMode={targeting?.spec.mode ?? null}
          targetingLabel={targeting?.abilityLabel ?? null}
          targetingSide={targeting?.spec.side ?? null}
          backdropImage={battle.backdropImage ?? fallbackBackdropImage}
          placeName={battle.placeName ?? null}
          placeDescription={placeDescription}
          dayPhase={dayPhase}
          clockLabel={clockLabel}
          latestBeat={
            battle.logs.length > 0
              ? {
                  actorName: battle.logs[battle.logs.length - 1].actorName,
                  abilityName: battle.logs[battle.logs.length - 1].abilityName,
                  text: battle.logs[battle.logs.length - 1].text
                }
              : null
          }
          activeCues={activeCues}
          activeBanner={activeBanner}
          onSelectCombatant={handleSelectCombatant}
          onHoverCombatant={setHovered}
          onClearSelection={() => {
            if (targeting) cancelTargeting()
            else if (lockedTargetId) setLockedTargetId(null)
          }}
          onToggleAutoAi={toggleAutoAi}
          onInspectSheet={(sheetId) => setInspectSheet(sheetId)}
        />

        {catalog && inspectSheet && (
          <GameScreens
            open="character"
            sheet={inspectSheet}
            partyIds={partySide.map((u) => u.sheet).filter((s): s is string => Boolean(s))}
            tokens={tokens}
            catalog={catalog}
            onOpen={(id) => {
              if (!id) setInspectSheet(null)
            }}
            onSheet={(next) => setInspectSheet(next)}
          />
        )}

        {/* SHARED BG3-STYLE TARGETING CONFIRM BAR */}
        {targeting && (
          <div className="pointer-events-none absolute inset-x-4 bottom-24 z-35 flex justify-center">
            <TargetingConfirmBar
              nameOf={(id) => byId.get(id)?.name ?? id}
              previewIds={previewIds}
              onConfirm={fireConfirmedTargets}
              className="max-w-3xl"
            />
          </div>
        )}

        {/* COLLAPSIBLE COMBAT LOG DRAWER */}
        {drawer === 'log' && (
          <aside className="pointer-events-auto absolute right-3 top-3 z-35 flex max-h-[65%] w-[360px] flex-col border border-line/70 tone-panel-95 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line/50 px-3 py-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">
                COMBAT LOG ({battle.logs.length})
              </span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="text-dim hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-3 text-[11.5px]">
              {battle.logs.map((l) => (
                <div key={l.id} className="border-b border-line/20 pb-1.5 leading-snug">
                  <span className="mr-1.5 font-data text-[9.5px] text-faint">R{l.round}</span>
                  <span className="mr-1 font-semibold text-ink">{l.actorName}:</span>
                  <span className="text-dim">{l.text}</span>
                </div>
              ))}
              <div ref={logBottomRef} />
            </div>
          </aside>
        )}

        {/* COLLAPSIBLE AI NARRATOR / CHAT DRAWER */}
        {drawer === 'chat' && !embedded && (
          <aside className="pointer-events-auto absolute right-3 top-3 z-35 flex w-[420px] max-w-[calc(100%-1.5rem)] flex-col gap-2 border border-line/70 tone-panel-95 p-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line/50 pb-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">BATTLE NARRATOR & CHAT</span>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="text-dim hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <AgentNarrationStream sessionId={narrationSessionId} compact className="w-full" />
            <PlayerChatOverlay
              worldId={world}
              saveId={saveId}
              playerSheet={activeCombatant?.sheet ?? player}
              playerName={activeCombatant?.name ?? 'Player'}
              playerImage={activeCombatant?.image ?? null}
              targetSheet={lockedTargetId ? (byId.get(lockedTargetId)?.sheet ?? null) : null}
              targetName={lockedTargetId ? (byId.get(lockedTargetId)?.name ?? null) : null}
              targetImage={lockedTargetId ? (byId.get(lockedTargetId)?.image ?? null) : null}
              tokens={tokens}
              placeKey={battle.placeKey ?? null}
              placeName={battle.placeName ?? null}
              inline
              onInspect={(sheetId) => setInspectSheet(sheetId)}
              className="min-h-0 flex-1"
            />
          </aside>
        )}

        {/* UNIFIED COMPACT PLAYABLE CARD HAND (BATTLE MODE) */}
        <PlayCardHand
          visitor={activeToken?.visitor ?? null}
          catalog={catalog}
          disabled={!isManualPartyTurn}
          disabledHint={
            activeUnit?.isAutoAi
              ? `${activeUnit.name} is on Auto-AI — toggle MANUAL on their card to take control.`
              : `Waiting for ${activeUnit?.name ?? 'combatant'} to finish their turn…`
          }
          onTriggerAbility={triggerAbility}
          onTriggerItem={triggerItem}
          leading={
            activeUnit ? (
              <div className="flex shrink-0 items-center gap-2 border-r border-line/50 pr-2.5">
                <div
                  className={cn(
                    'h-10 w-10 shrink-0 overflow-hidden border',
                    activeUnit.side === 'hostile' ? 'border-alert' : 'border-tint-cyan'
                  )}
                >
                  <SheetPortrait image={activeUnit.image} className="h-full w-full" />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="max-w-[116px] truncate text-[11.5px] font-bold text-ink">{activeUnit.name}</span>
                  {isManualPartyTurn ? (
                    <div className="flex items-center gap-1 text-[9px] font-bold">
                      <span
                        title={battle.economy.actionUsed ? 'Action spent' : 'Action ready'}
                        className={cn(
                          'border px-1 py-px',
                          battle.economy.actionUsed
                            ? 'border-line/30 text-faint line-through opacity-50'
                            : 'border-accent/70 bg-accent/15 text-accent'
                        )}
                      >
                        ACT
                      </span>
                      <span
                        title={battle.economy.bonusActionUsed ? 'Bonus Action spent' : 'Bonus Action ready'}
                        className={cn(
                          'border px-1 py-px',
                          battle.economy.bonusActionUsed
                            ? 'border-line/30 text-faint line-through opacity-50'
                            : 'border-tint-cyan/70 bg-tint-cyan/15 text-tint-cyan'
                        )}
                      >
                        BON
                      </span>
                      <span
                        title={battle.economy.reactionUsed ? 'Reaction spent' : 'Reaction ready'}
                        className={cn(
                          'border px-1 py-px',
                          battle.economy.reactionUsed
                            ? 'border-line/30 text-faint line-through opacity-50'
                            : 'border-tint-purple/70 bg-tint-purple/15 text-tint-purple'
                        )}
                      >
                        REA
                      </span>
                    </div>
                  ) : (
                    <span className="flex items-center gap-1 text-[9.5px] font-semibold text-dim">
                      <Bot className="h-3 w-3 text-accent animate-pulse" />
                      <span>{activeUnit.side === 'party' ? 'Auto-AI…' : 'AI…'}</span>
                    </span>
                  )}
                </div>
              </div>
            ) : undefined
          }
          trailing={
            <div className="flex shrink-0 items-stretch gap-1">
              <button
                type="button"
                disabled={!isManualPartyTurn}
                onClick={() => void endTurn()}
                title={`End turn (${endTurnDisplay})`}
                className={cn(
                  'flex items-center gap-1 border px-3 text-[10.5px] font-extrabold caps-5 transition-all',
                  isManualPartyTurn
                    ? 'border-accent bg-accent text-on-accent hover:opacity-90 cursor-pointer'
                    : 'border-line/30 tone-well-50 text-faint opacity-50 cursor-not-allowed'
                )}
              >
                <span>End</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setDrawer((d) => (d === 'log' ? 'none' : 'log'))}
                  title="Toggle Combat Log"
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1 border px-2 text-[9px] font-bold transition-colors cursor-pointer',
                    drawer === 'log'
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/50 tone-well-80 text-dim hover:text-ink'
                  )}
                >
                  <ScrollText className="h-2.5 w-2.5" />
                  <span>Log</span>
                </button>
                {!embedded && (
                  <button
                    type="button"
                    onClick={() => setDrawer((d) => (d === 'chat' ? 'none' : 'chat'))}
                    title="Toggle AI Narrator & Chat"
                    className={cn(
                      'flex flex-1 items-center justify-center gap-1 border px-2 text-[9px] font-bold transition-colors cursor-pointer',
                      drawer === 'chat'
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/50 tone-well-80 text-dim hover:text-ink'
                    )}
                  >
                    <MessageSquare className="h-2.5 w-2.5" />
                    <span>Chat</span>
                  </button>
                )}
              </div>
            </div>
          }
        />
      </div>

      {/* VICTORY / DEFEAT / FLED OUTCOME OVERLAY */}
      {battle.status !== 'active' && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-scrim/80 p-4 backdrop-blur-[var(--panel-blur)]">
          <div
            className={cn(
              'flex w-[500px] max-w-[94vw] flex-col border bg-panel p-5 shadow-2xl',
              battle.status === 'victory'
                ? 'border-accent'
                : battle.status === 'defeat'
                  ? 'border-alert'
                  : 'border-line-strong'
            )}
          >
            <div className="flex items-center gap-2.5 border-b border-line/60 pb-3">
              {battle.status === 'victory' ? (
                <Trophy className="h-6 w-6 text-accent" />
              ) : battle.status === 'defeat' ? (
                <Skull className="h-6 w-6 text-alert" />
              ) : (
                <Flag className="h-6 w-6 text-dim" />
              )}
              <div className="flex flex-col">
                <span
                  className={cn(
                    'text-[16px] font-extrabold caps-10',
                    battle.status === 'defeat' ? 'text-alert' : 'text-ink'
                  )}
                >
                  {battle.status === 'victory'
                    ? battle.arena?.floor
                      ? `Floor ${battle.arena.floor} Cleared`
                      : 'Victory Achieved'
                    : battle.status === 'defeat'
                      ? battle.arena?.floor
                        ? `Defeated on Floor ${battle.arena.floor}`
                        : 'Party Defeated'
                      : 'Withdrew from Battle'}
                </span>
                <span className="text-[11px] text-dim">
                  {battle.arena?.title ? `${battle.arena.title} · ` : ''}
                  {battle.round} round{battle.round === 1 ? '' : 's'} · {partySide.filter((u) => !u.isDead).length} / {partySide.length} standing
                </span>
              </div>
            </div>

            {battle.status === 'victory' && (
              <div className="flex flex-col gap-3 py-4 text-[12px]">
                <p className="leading-relaxed text-dim">
                  All hostile combatants have been defeated or pacified.
                </p>
                {battle.victorySummary && (
                  <div className="flex flex-col gap-2 border border-line/40 tone-well-50 p-3">
                    {battle.victorySummary.defeatedNames.length > 0 && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-faint caps">Defeated</span>
                        <span className="font-semibold text-ink truncate max-w-[280px]">
                          {battle.victorySummary.defeatedNames.join(', ')}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-faint caps">Experience</span>
                      <span className="font-data font-bold text-tint-cyan">+{battle.victorySummary.xpAwarded} XP</span>
                    </div>
                    {battle.victorySummary.goldAwarded > 0 && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-faint caps">Gold Spoils</span>
                        <span className="flex items-center gap-1 font-data font-bold text-accent">
                          <Coins className="h-3 w-3" />
                          +{battle.victorySummary.goldAwarded} GP
                        </span>
                      </div>
                    )}
                    {battle.victorySummary.items.length > 0 && (
                      <div className="flex flex-col gap-1 border-t border-line/35 pt-2">
                        <span className="font-label text-[9.5px] caps-5 text-faint">Spoils & Loot</span>
                        <div className="flex flex-wrap gap-1.5">
                          {battle.victorySummary.items.map((drop) => (
                            <span
                              key={drop.id}
                              className="border border-accent/40 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-ink"
                            >
                              {drop.label} {drop.count > 1 ? `×${drop.count}` : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={resolving}
                    onClick={async () => {
                      setResolving(true)
                      await claimVictory()
                      setResolving(false)
                    }}
                    className="flex h-10 items-center justify-center gap-2 border border-accent bg-accent text-[12px] font-bold caps-5 text-on-accent transition-all hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {resolving
                        ? 'Claiming…'
                        : battle.arena?.sourceBoardId
                          ? 'Claim Rewards & Continue'
                          : 'Claim Rewards & Return to World'}
                    </span>
                  </button>
                  {battle.arena?.sourceBoardId && (
                    <button
                      type="button"
                      disabled={resolving}
                      onClick={async () => {
                        setResolving(true)
                        await endBattle()
                        setResolving(false)
                      }}
                      className="flex h-8 items-center justify-center gap-1.5 border border-line/60 tone-well-70 text-[11px] font-semibold text-dim transition-colors hover:border-line-strong hover:text-ink disabled:opacity-50 cursor-pointer"
                    >
                      <span>Pause Climb & Return to Sanctuary</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {battle.status === 'defeat' && (
              <div className="flex flex-col gap-2.5 py-4 text-[12px]">
                <p className="leading-relaxed text-dim">
                  Your party has fallen. Choose how to continue — your characters will be stabilized so you are never trapped in a death loop.
                </p>

                {showLoadSave ? (
                  <div className="flex flex-col gap-2 border border-line/50 tone-well-60 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-[10px] font-bold caps-8 text-accent">LOAD SAVE IN PLAY VIEW</span>
                      <button
                        type="button"
                        onClick={() => setShowLoadSave(false)}
                        className="text-[11px] text-dim hover:text-ink cursor-pointer"
                      >
                        Back
                      </button>
                    </div>
                    <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                      {(worldSaves?.saves ?? []).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={async () => {
                            try {
                              await engine('saves.select', { world, id: s.id })
                              toast.success('Save Loaded', s.name)
                              setShowLoadSave(false)
                            } catch (err) {
                              failed('Could not load save')(err)
                            }
                          }}
                          className={cn(
                            'flex items-center justify-between border px-2.5 py-1.5 text-left text-[11.5px] transition-colors cursor-pointer',
                            s.id === saveId
                              ? 'border-accent/60 bg-accent/10 text-ink'
                              : 'border-line/40 tone-panel-70 text-dim hover:border-line hover:text-ink'
                          )}
                        >
                          <span className="truncate font-semibold">{s.name}</span>
                          <span className="font-data text-[10px] text-faint">
                            {new Date(s.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </button>
                      ))}
                      {(!worldSaves?.saves || worldSaves.saves.length === 0) && (
                        <span className="py-2 text-center text-[11px] text-faint">No saves available.</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {(() => {
                      const leaderTok = tokens.find((t) => t.visitor.sheet === player)
                      const rate = leaderTok?.visitor.game && catalog ? (recordStat(leaderTok.visitor.game, catalog, 'recovery_rate') ?? 0.5) : 0.5
                      const pct = Math.max(5, Math.min(100, Math.round(rate * 100)))
                      return (
                        <button
                          type="button"
                          disabled={resolving}
                          onClick={async () => {
                            setResolving(true)
                            const destMap = await wakeAtRestPoint()
                            if (destMap && onGoMap) onGoMap(destMap)
                            setResolving(false)
                          }}
                          className="flex items-center justify-between border border-accent bg-accent px-3.5 py-2.5 text-left text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-bold text-[12px]">
                            <BedDouble className="h-4 w-4 shrink-0" />
                            <span>
                              {save?.respawn ? `Wake at ${save.respawn.label}` : 'Wake at Last Rest Point'}
                            </span>
                          </span>
                          <span className="font-data text-[10.5px] font-bold opacity-90">{pct}% HP</span>
                        </button>
                      )
                    })()}

                    <button
                      type="button"
                      disabled={resolving}
                      onClick={async () => {
                        setResolving(true)
                        await retryBattle()
                        setResolving(false)
                      }}
                      className="flex items-center justify-between border border-line/60 tone-well-80 px-3.5 py-2 text-left text-ink transition-colors hover:border-tint-cyan hover:text-tint-cyan disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[12px]">
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>Retry Battle</span>
                      </span>
                      <span className="text-[10.5px] text-faint">Restore pre-battle state</span>
                    </button>

                    <button
                      type="button"
                      disabled={resolving}
                      onClick={async () => {
                        setResolving(true)
                        await retreatFromBattle()
                        setResolving(false)
                      }}
                      className="flex items-center justify-between border border-line/60 tone-well-80 px-3.5 py-2 text-left text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[12px]">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>Retreat & Recover</span>
                      </span>
                      <span className="text-[10.5px] text-faint">Fall back clear of enemies</span>
                    </button>

                    <button
                      type="button"
                      disabled={resolving}
                      onClick={async () => {
                        setResolving(true)
                        const summary = await acceptDefeat()
                        if (summary) {
                          useDialogue.getState().openConversation()
                          void sendParleyToChat({
                            worldId: world,
                            saveId,
                            playerSheet: player,
                            playerName: partySide[0]?.name ?? 'Player',
                            npcSheet: hostileSide[0]?.sheet ?? null,
                            npcName: hostileSide[0]?.name ?? 'Narrator',
                            placeKey: battle.placeKey ?? null,
                            said: summary
                          })
                        }
                        setResolving(false)
                      }}
                      className="flex items-center justify-between border border-tint-purple/50 bg-tint-purple/10 px-3.5 py-2 text-left text-ink transition-colors hover:border-tint-purple hover:bg-tint-purple/20 disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[12px]">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-tint-purple" />
                        <span>Accept Defeat (Continue Story)</span>
                      </span>
                      <span className="text-[10.5px] text-dim">1 HP · Narrate with DM</span>
                    </button>

                    <button
                      type="button"
                      disabled={resolving}
                      onClick={() => setShowLoadSave(true)}
                      className="flex items-center justify-between border border-line/40 tone-well-50 px-3.5 py-2 text-left text-dim transition-colors hover:border-line hover:text-ink disabled:opacity-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[12px]">
                        <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                        <span>Load Save…</span>
                      </span>
                      <span className="text-[10.5px] text-faint">In-Play save picker</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {battle.status === 'fled' && (
              <div className="flex flex-col gap-3 py-4 text-[12px]">
                <p className="leading-relaxed text-dim">
                  The party disengaged clear of enemy reach with brief recovery grace.
                </p>
                <button
                  type="button"
                  disabled={resolving}
                  onClick={async () => {
                    setResolving(true)
                    await endBattle('flee')
                    setResolving(false)
                  }}
                  className="flex h-9 items-center justify-center gap-2 border border-line-strong tone-well-85 text-[12px] font-bold caps-5 text-ink transition-all hover:border-accent hover:text-accent cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Return to World</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
