import { create } from 'zustand'
import type { EffectTargetRef } from '@shared/effects'
import { type ActionPiece, Health, Stats, actionHasGroup, usableAbilities } from '@shared/game/components'
import { GameEntity, type Catalog, type TimeDef } from '@shared/game/core'
import { HARM } from '@shared/game/effectGroups'
import type { BattleRecord } from '@shared/game/state/battle'
import type { BattleState, CombatAttack, Combatant } from '@shared/game/state/BattleStateMachine'
import type { MapToken } from '../../maps/TokenLayer'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { usePlayScene } from '../scenes/sceneStore'
import { usePlayMode } from './playModeStore'
import { useTargeting } from '../targeting/targetingStore'
import { findDefenseRollAbility, runAbilityUse } from './combatGate'

function attacksOf(entity: GameEntity | null): CombatAttack[] {
  if (!entity) return []
  return usableAbilities(entity)
    .filter((a) => actionHasGroup(a, HARM))
    .map((a) => {
      const dmg = a.comps
        .filter((c) => (c.constructor as typeof ActionPiece).GROUP === HARM)
        .flatMap((c) => c.tooltipRows())
        .map((r) => r.value)
        .filter(Boolean)
        .join(' + ')
      return { id: a.uid, name: String(a.params.label || a.id), range: a.reach(), damage: dmg }
    })
}

function projectBattle(
  record: BattleRecord | null,
  tokens: MapToken[],
  catalog: Catalog | null,
  timeDef: TimeDef | null
): BattleState | null {
  if (!record) return null
  const activeId = record.queue[record.activeIndex]?.id
  const speedStat = timeDef?.speedStat ?? ''
  const defaultSpeed = speedStat ? (catalog?.stat(speedStat)?.default ?? 0) : 0
  let activeDodging = false

  const queue: Combatant[] = record.queue.map((p) => {
    const tok = tokens.find((t) => (p.kind === 'sheet' ? t.visitor.sheet === p.id : t.visitor.token === p.id))
    const v = tok?.visitor
    const ent = v?.game && catalog ? GameEntity.fromRecord(v.game, catalog) : null
    const hpComp = ent?.comp(Health)
    const hp = hpComp
      ? { cur: hpComp.isDead ? 0 : Math.max(0, Math.round(hpComp.get())), max: Math.max(1, Math.round(hpComp.max())) }
      : (v?.hp ?? { cur: 0, max: 0 })
    const ac = ent?.comp(Stats)?.value('armour') ?? (catalog?.stat('armour')?.default ?? 0)
    const statSpeed = speedStat ? ent?.comp(Stats)?.value(speedStat) : undefined
    const speedMax = statSpeed || defaultSpeed
    if (p.id === activeId && ent) {
      activeDodging = Boolean(ent.rollFlags('incoming').disadvantage)
    }
    return {
      id: p.id,
      name: v?.name ?? p.id,
      sheet: p.kind === 'sheet' ? p.id : undefined,
      image: v?.image ?? null,
      isPlayer: p.side === 'party',
      isAlly: p.side === 'ally',
      initiative: p.initiative,
      hp,
      ac,
      speedMax,
      at: tok?.at,
      attacks: attacksOf(ent),
      faction: p.faction || v?.faction || null
    }
  })

  return {
    id: record.id,
    placeKey: record.placeKey ?? null,
    placeName: record.placeName ?? null,
    backdropImage: record.backdropImage ?? null,
    round: record.round,
    queue,
    activeTurnIndex: Math.min(Math.max(0, record.activeIndex), Math.max(0, queue.length - 1)),
    economy: {
      actionUsed: record.economy.actionUsed,
      bonusActionUsed: record.economy.bonusActionUsed,
      reactionUsed: Boolean(activeId && record.economy.reactionUsedBy[activeId]),
      isDodging: activeDodging
    },
    status: record.status,
    logs: record.logs.map((l) => ({
      id: l.id,
      round: l.round,
      actorId: l.actorId,
      actorName: l.actorName,
      text: l.text,
      type: l.type,
      timestamp: l.timestamp,
      ...(l.abilityName ? { abilityName: l.abilityName } : {}),
      ...(l.impacts?.length ? { impacts: l.impacts } : {})
    })),
    victorySummary: record.victorySummary ?? null,
    hasSnapshot: Boolean(record.snapshot),
    arena: record.arena ?? null
  }
}

interface GameEngineStore {
  world: string | null
  map: string | null
  tileWidth: number
  tileFeet: number
  catalog: Catalog | null
  timeDef: TimeDef | null
  tokens: MapToken[]
  tokensSig: string
  record: BattleRecord | null
  battle: BattleState | null
  /** Party member IDs set to Auto-AI control during battle. */
  autoAiIds: string[]

  syncFromSave: (opts: {
    world: string
    map: string
    tileWidth: number
    tileFeet: number
    record: BattleRecord | null
    tokens: MapToken[]
    tokensSig?: string
    catalog: Catalog | null
    timeDef: TimeDef | null
  }) => void

  toggleAutoAi: (id: string) => void
  startBattle: (initiatorId: string, targetIds: string[]) => Promise<void>
  endTurn: () => Promise<void>
  dodgeAction: () => Promise<void>
  attackTarget: (targetId: string, abilityKey?: string) => Promise<void>
  useAbilityTargets: (abilityKey: string, targetIds: string[], abilityLabel?: string) => Promise<void>
  executeAiTurn: (allowParty?: boolean) => Promise<void>
  parleyWithEnemy: (enemyId: string, recruited?: boolean, checkId?: string) => Promise<void>
  claimVictory: () => Promise<void>
  retryBattle: () => Promise<void>
  wakeAtRestPoint: () => Promise<string | null>
  retreatFromBattle: () => Promise<void>
  acceptDefeat: () => Promise<string | null>
  endBattle: (outcome?: 'victory' | 'defeat' | 'flee') => Promise<void>
}

function syncBattleRecord(get: () => GameEngineStore, record: BattleRecord | null | undefined): void {
  const { world, map, tileWidth, tileFeet, tokens, tokensSig, catalog, timeDef } = get()
  if (!world || !map) return
  get().syncFromSave({
    world,
    map,
    tileWidth,
    tileFeet,
    record: record ?? null,
    tokens,
    tokensSig,
    catalog,
    timeDef
  })
}

export const useGameState = create<GameEngineStore>((set, get) => ({
  world: null,
  map: null,
  tileWidth: 32,
  tileFeet: 5,
  catalog: null,
  timeDef: null,
  tokens: [],
  tokensSig: '',
  record: null,
  battle: null,
  autoAiIds: [],

  syncFromSave: ({ world, map, tileWidth, tileFeet, record, tokens, tokensSig = '', catalog, timeDef }) => {
    const prev = get()
    if (
      prev.world === world &&
      prev.map === map &&
      prev.tileWidth === tileWidth &&
      prev.tileFeet === tileFeet &&
      prev.record === record &&
      prev.tokensSig === tokensSig &&
      prev.catalog === catalog &&
      prev.timeDef === timeDef
    ) {
      if (!record) usePlayScene.getState().endBattle()
      return
    }
    const prevStatus = prev.record?.status ?? null
    const battle = projectBattle(record, tokens, catalog, timeDef)
    set({ world, map, tileWidth, tileFeet, catalog, timeDef, tokens, tokensSig, record, battle })
    if (record && prevStatus === null) {
      useTargeting.getState().cancel()
      usePlayScene.getState().startBattle()
      usePlayMode.getState().enterBattle(record.id)
    } else if (!record) {
      useTargeting.getState().cancel()
      usePlayScene.getState().endBattle()
      if (usePlayMode.getState().mode.kind === 'battle') {
        usePlayMode.getState().setExplore()
      }
    }
  },

  toggleAutoAi: (id) =>
    set((s) => ({
      autoAiIds: s.autoAiIds.includes(id) ? s.autoAiIds.filter((x) => x !== id) : [...s.autoAiIds, id]
    })),

  startBattle: async (initiatorId, targetIds) => {
    const { world, map } = get()
    if (!world || !map || !initiatorId || !targetIds.length) return
    try {
      const saved = await engine('battle.start', { world, map, initiatorId, targetIds })
      syncBattleRecord(get, saved.battle)
    } catch (err) {
      failed('Could not start battle')(err)
    }
  },

  endTurn: async () => {
    const { world } = get()
    if (!world) return
    useTargeting.getState().cancel()
    try {
      const saved = await engine('battle.endTurn', { world })
      syncBattleRecord(get, saved.battle)
    } catch (err) {
      failed('Could not end turn')(err)
    }
  },

  dodgeAction: async () => {
    const { world, battle, tokens, catalog } = get()
    if (!world || !battle || battle.status !== 'active' || !catalog) return
    const active = battle.queue[battle.activeTurnIndex]
    if (!active?.sheet) return
    const tok = tokens.find((t) => t.visitor.sheet === active.sheet)
    const ent = tok?.visitor.game ? GameEntity.fromRecord(tok.visitor.game, catalog) : null
    if (!ent) return
    const ability = findDefenseRollAbility(ent, catalog)
    if (!ability) {
      toast.info('Ability Missing', 'Active combatant has no defensive ability (e.g. Dodge).')
      return
    }
    runAbilityUse({
      sheet: active.sheet,
      entity: ent,
      ability,
      target: { sheet: active.sheet },
      at: null,
      distance: 0,
      world,
      battle
    })
  },

  useAbilityTargets: async (abilityKey, targetIds, abilityLabel) => {
    const { world, battle } = get()
    if (!world || !battle || battle.status !== 'active') return
    const active = battle.queue[battle.activeTurnIndex]
    if (!active?.sheet) return
    const refs: EffectTargetRef[] = []
    for (const id of targetIds) {
      const c = battle.queue.find((q) => q.id === id || q.sheet === id)
      if (!c) continue
      refs.push(c.sheet ? { sheet: c.sheet } : { creature: c.id })
    }
    const primary = refs[0] ?? { sheet: active.sheet }
    try {
      const msg = await engine('game.useAbility', {
        sheet: active.sheet,
        ability: abilityKey,
        target: primary,
        targets: refs.length ? refs : [primary],
        world,
        at: null,
        distance: 0
      })
      toast.info(abilityLabel ?? 'Ability', msg)
    } catch (err) {
      failed(`Could not use ${abilityLabel ?? 'ability'}`)(err)
    }
  },

  attackTarget: async (targetId, abilityKey) => {
    const { battle } = get()
    if (!battle || battle.status !== 'active') return
    const active = battle.queue[battle.activeTurnIndex]
    const target = battle.queue.find((c) => c.id === targetId || c.sheet === targetId)
    if (!active || !active.sheet || !target) return
    const chosen = (abilityKey ? active.attacks.find((a) => a.id === abilityKey || a.name === abilityKey) : null) ?? active.attacks[0]
    if (!chosen) {
      toast.info('No Attack', `${active.name} has no usable attack ability.`)
      return
    }
    await get().useAbilityTargets(chosen.id, [target.id], chosen.name)
  },

  executeAiTurn: async (allowParty = false) => {
    const { world } = get()
    if (!world) return
    try {
      const saved = await engine('battle.stepAi', { world, allowParty })
      syncBattleRecord(get, saved.battle)
    } catch (err) {
      failed('AI turn failed')(err)
    }
  },

  parleyWithEnemy: async (enemyId, recruited = false, checkId) => {
    const { world } = get()
    if (!world) return
    try {
      const saved = await engine('battle.parley', { world, targetId: enemyId, mode: recruited ? 'recruit' : 'truce', checkId })
      syncBattleRecord(get, saved.battle)
    } catch (err) {
      failed('Could not parley')(err)
    }
  },

  claimVictory: async () => {
    const { world } = get()
    useTargeting.getState().cancel()
    if (!world) return
    try {
      const saved = await engine('battle.claimVictory', { world })
      syncBattleRecord(get, saved.battle)
      usePlayScene.getState().endBattle()
      usePlayMode.getState().setExplore()
    } catch (err) {
      failed('Could not claim victory rewards')(err)
    }
  },

  retryBattle: async () => {
    const { world } = get()
    useTargeting.getState().cancel()
    if (!world) return
    try {
      const saved = await engine('battle.retry', { world })
      syncBattleRecord(get, saved.battle)
      toast.info('Battle Restarted', 'Restored pre-battle state.')
    } catch (err) {
      failed('Could not retry battle')(err)
    }
  },

  wakeAtRestPoint: async () => {
    const { world } = get()
    useTargeting.getState().cancel()
    if (!world) return null
    try {
      const saved = await engine('battle.wakeAtRestPoint', { world })
      syncBattleRecord(get, saved.battle)
      usePlayScene.getState().endBattle()
      usePlayMode.getState().setExplore()
      toast.info('Recovered', saved.respawn ? `Woke at ${saved.respawn.label}.` : 'Recovered at safe point.')
      return saved.respawn?.map ?? null
    } catch (err) {
      failed('Could not wake at rest point')(err)
      return null
    }
  },

  retreatFromBattle: async () => {
    const { world } = get()
    useTargeting.getState().cancel()
    if (!world) return
    try {
      const saved = await engine('battle.retreat', { world })
      syncBattleRecord(get, saved.battle)
      usePlayScene.getState().endBattle()
      usePlayMode.getState().setExplore()
      toast.info('Retreated', 'The party fell back and recovered safely.')
    } catch (err) {
      failed('Could not retreat from battle')(err)
    }
  },

  acceptDefeat: async () => {
    const { world } = get()
    useTargeting.getState().cancel()
    if (!world) return null
    try {
      const res = await engine('battle.acceptDefeat', { world })
      syncBattleRecord(get, res.save.battle)
      usePlayScene.getState().endBattle()
      return res.defeatSummary
    } catch (err) {
      failed('Could not accept defeat')(err)
      return null
    }
  },

  endBattle: async (outcome) => {
    const { world, battle } = get()
    useTargeting.getState().cancel()
    if (!world) {
      set({ record: null, battle: null })
      usePlayScene.getState().endBattle()
      usePlayMode.getState().setExplore()
      return
    }
    try {
      if (outcome === 'flee' && battle?.status === 'active') {
        await engine('battle.flee', { world })
      }
      const saved = await engine('battle.end', { world })
      syncBattleRecord(get, saved.battle)
      usePlayScene.getState().endBattle()
      usePlayMode.getState().setExplore()
    } catch (err) {
      failed('Could not close battle')(err)
    }
  }
}))
