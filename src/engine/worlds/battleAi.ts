import type { EffectResult } from '@shared/effects'
import { actionHasGroup, cleaveIndices, Body, usableAbilities, type Ability, type UseContext } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { HARM } from '@shared/game/effectGroups'
import type { GameSave } from '@shared/game/save'
import type { BattleActionImpact, BattleParticipant } from '@shared/game/state/battle'
import { noteFailure } from '../util/report'
import { consumeTurnCost, type CombatCost } from './battleGate'
import { advanceTurnInContext, withBattleWorld, type BattleWorldContext } from './battle'
import { saveInPlay } from './playLayer'

/** An ability's worth to the AI. One whose formula can't be evaluated scores 0 and is reported, so a broken ability can't stop a turn. */
function scoreOf(ability: Ability, ctx: UseContext): number {
  try {
    return ability.score(ctx)
  } catch (err) {
    noteFailure(err, 'game', `AI could not score ability "${ability.id}"`)
    return 0
  }
}

interface PlannedStep {
  ability: Ability
  cost: CombatCost
  targetIds: string[]
  targetEntities: GameEntity[]
  score: number
}

function canAffordCost(battle: NonNullable<BattleWorldContext['battle']>, cost: CombatCost): boolean {
  if (cost === 'action') return !battle.economy.actionUsed
  if (cost === 'bonus') return !battle.economy.bonusActionUsed
  return true
}

function isSameAlliance(a: BattleParticipant['side'], b: BattleParticipant['side']): boolean {
  const aFriendly = a === 'party' || a === 'ally'
  const bFriendly = b === 'party' || b === 'ally'
  return aFriendly === bFriendly
}

function impactFromDelta(
  targetId: string,
  targetName: string,
  hpBefore: number,
  hpAfter: number,
  results: EffectResult[]
): BattleActionImpact {
  const crit = results.some((r) => /\bcrit/i.test(r.line))
  if (hpAfter < hpBefore) {
    const amount = Math.max(1, Math.round(hpBefore - hpAfter))
    return {
      targetId,
      targetName,
      kind: hpAfter <= 0 ? 'death' : 'damage',
      amount,
      ...(crit ? { crit: true } : {})
    }
  }
  if (hpAfter > hpBefore) {
    return {
      targetId,
      targetName,
      kind: 'heal',
      amount: Math.max(1, Math.round(hpAfter - hpBefore))
    }
  }
  if (results.some((r) => /\bmiss(ed|es)?\b/i.test(r.line))) {
    return { targetId, targetName, kind: 'miss', label: 'MISS' }
  }
  const note = results.map((r) => r.line).filter(Boolean).join(' ').slice(0, 42)
  return { targetId, targetName, kind: note ? 'buff' : 'info', ...(note ? { label: note } : {}) }
}

/**
 * Executes one formation-native AI turn (`battle.stepAi`):
 * - No grid movement or pathfinding; all combatants stand in opposing groups (`distance: 0`).
 * - Evaluates `self`, `single`, `multi`, `cleave`, and `group` abilities across Action and Bonus Action budgets.
 * - Supports both hostile/ally AI and optional Auto-AI party members (`allowParty: true`).
 * - Always advances the turn in `finally`.
 */
export function stepAiTurn(worldId: string, opts: { allowParty?: boolean } = {}): GameSave {
  withBattleWorld(worldId, (ctx) => {
    const initialBattle = ctx.battle
    if (!initialBattle || initialBattle.status !== 'active') return

    try {
      const active = initialBattle.queue[initialBattle.activeIndex]
      if (!active) return
      if (active.side === 'party' && !opts.allowParty) return

      const ai = ctx.entity(active.id)
      if (!ai || ai.comp(Body)?.isDead) return

      const livingOpponents = () =>
        (ctx.battle?.queue ?? []).filter(
          (p) => !isSameAlliance(p.side, active.side) && !ctx.entity(p.id)?.comp(Body)?.isDead
        )
      const livingAllies = () =>
        (ctx.battle?.queue ?? []).filter(
          (p) => isSameAlliance(p.side, active.side) && !ctx.entity(p.id)?.comp(Body)?.isDead
        )

      const planBest = (): PlannedStep | null => {
        const b = ctx.battle
        if (!b || b.status !== 'active') return null
        const opponents = livingOpponents()
        const allies = livingAllies()
        if (!opponents.length) return null

        let best: PlannedStep | null = null
        const consider = (ability: Ability, cost: CombatCost, targetIds: string[], targetEntities: GameEntity[], score: number) => {
          if (score <= 0 || !targetEntities.length) return
          if (!best || score > best.score) {
            best = { ability, cost, targetIds, targetEntities, score }
          }
        }

        for (const ability of usableAbilities(ai)) {
          const cost = String(ability.params.action || 'action') as CombatCost
          if (!canAffordCost(b, cost)) continue
          const spec = ability.targeting()

          if (spec.mode === 'self') {
            const s = scoreOf(ability, { user: ai, target: ai, at: null, distance: 0 })
            consider(ability, cost, [active.id], [ai], s)
            continue
          }

          const pool =
            spec.side === 'enemy'
              ? opponents
              : spec.side === 'ally'
                ? allies
                : actionHasGroup(ability, HARM)
                  ? opponents
                  : allies

          const entries = pool
            .map((p) => ({ p, ent: ctx.entity(p.id) }))
            .filter((x): x is { p: BattleParticipant; ent: GameEntity } => Boolean(x.ent))
          if (!entries.length) continue

          if (spec.mode === 'group') {
            const total = entries.reduce(
              (sum, e) => sum + scoreOf(ability, { user: ai, target: e.ent, at: null, distance: 0 }),
              0
            )
            consider(
              ability,
              cost,
              entries.map((e) => e.p.id),
              entries.map((e) => e.ent),
              total
            )
            continue
          }

          if (spec.mode === 'cleave') {
            for (let idx = 0; idx < entries.length; idx++) {
              const idxs = cleaveIndices(entries.length, idx, spec.count)
              const slice = idxs.map((i) => entries[i])
              const total = slice.reduce(
                (sum, e) => sum + scoreOf(ability, { user: ai, target: e.ent, at: null, distance: 0 }),
                0
              )
              consider(
                ability,
                cost,
                slice.map((e) => e.p.id),
                slice.map((e) => e.ent),
                total
              )
            }
            continue
          }

          if (spec.mode === 'multi') {
            const scored = entries
              .map((e) => ({ ...e, score: scoreOf(ability, { user: ai, target: e.ent, at: null, distance: 0 }) }))
              .filter((e) => e.score > 0)
              .sort((a, b) => b.score - a.score)
            if (!scored.length) continue

            const pickedIds: string[] = []
            const pickedEnts: GameEntity[] = []
            let total = 0
            if (spec.allowRepeat) {
              const top = scored[0]
              for (let k = 0; k < spec.count; k++) {
                pickedIds.push(top.p.id)
                pickedEnts.push(top.ent)
                total += top.score
              }
            } else {
              for (const item of scored.slice(0, spec.count)) {
                pickedIds.push(item.p.id)
                pickedEnts.push(item.ent)
                total += item.score
              }
            }
            consider(ability, cost, pickedIds, pickedEnts, total)
            continue
          }

          // Single target
          for (const e of entries) {
            const s = scoreOf(ability, { user: ai, target: e.ent, at: null, distance: 0 })
            consider(ability, cost, [e.p.id], [e.ent], s)
          }
        }
        return best
      }

      const executePlan = (chosen: PlannedStep): boolean => {
        const b = ctx.battle
        if (!b || b.status !== 'active' || ai.comp(Body)?.isDead) return false

        const collected: EffectResult[] = []
        const impacts: BattleActionImpact[] = []
        const hpSnapshots = chosen.targetEntities.map((ent) => ent.comp(Body)?.get() ?? 0)

        const done = chosen.ability.useMany(ai, chosen.targetEntities, {
          at: null,
          distance: 0,
          collect: (r) => collected.push(r),
          onTarget: (target, idx, targetResults) => {
            if (!target) return
            const tid = chosen.targetIds[idx] ?? target.uid
            const before = hpSnapshots[idx] ?? 0
            const after = target.comp(Body)?.get() ?? before
            // Update remaining snapshots if the same target appears multiple times (allowRepeat)
            for (let j = idx + 1; j < chosen.targetEntities.length; j++) {
              if (chosen.targetEntities[j] === target) hpSnapshots[j] = after
            }
            impacts.push(impactFromDelta(tid, target.name, before, after, targetResults))
          }
        })
        if (done !== true) return false

        ctx.setBattle(consumeTurnCost(b, chosen.cost))
        const label = String(chosen.ability.params.label || chosen.ability.id)
        const line = collected.map((c) => c.line).filter(Boolean).join(' ')
        const uniqueTargets = [...new Set(chosen.targetEntities.map((e) => e.name))]
        ctx.addLog(
          active.id,
          ai.name,
          actionHasGroup(chosen.ability, HARM) ? 'attack' : 'info',
          line || `${ai.name} uses ${label}${uniqueTargets.length ? ` on ${uniqueTargets.join(', ')}` : ''}.`,
          { abilityName: label, impacts }
        )
        return true
      }

      for (let pass = 0; pass < 2; pass++) {
        const chosen = planBest()
        if (!chosen) break
        if (!executePlan(chosen)) break
        if (ai.comp(Body)?.isDead) return
      }
    } catch (err) {
      noteFailure(err, 'game', 'AI combat turn failed safely')
    } finally {
      if (ctx.battle?.status === 'active') {
        advanceTurnInContext(ctx)
      }
    }
  })

  return saveInPlay(worldId, false)!
}
