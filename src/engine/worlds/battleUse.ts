import { placedKey, type EffectResult, type EffectTargetRef, type PlacedRef } from '@shared/effects'
import { heldItems, Ability, Action, actionHasGroup, Body, usableAbilities, type UseContext } from '@shared/game/components'
import type { GameEntity } from '@shared/game/core'
import { HARM } from '@shared/game/effectGroups'
import { pointsDistanceFeet } from '@shared/game/nav'
import type { BattleActionImpact } from '@shared/game/state/battle'
import type { Point } from '@shared/shapes'
import { useAbility } from '../../modules/game/characters'
import { EngineHeldMap } from './heldMaps'
import { worlds } from './store'
import { ToolError } from '../tools/types'
import { activeBattleOf, assertActionCost, assertTurnActor, consumeTurnCost, type CombatCost } from './battleGate'
import { saveInPlay } from './playLayer'
import { startBattle, withBattleWorld, type BattleWorldContext } from './battle'

function mapOfToken(save: ReturnType<typeof saveInPlay>, tokenId: string): string | null {
  if (!save) return null
  if (save.battle?.status === 'active') return save.battle.map
  for (const [mapId, list] of Object.entries(save.stand)) {
    if (tokenId in list) return mapId
  }
  return Object.keys(save.stand)[0] ?? null
}

function targetIdOf(ref: EffectTargetRef | null): string | null {
  if (!ref) return null
  return ref.sheet || ref.creature || null
}

function actionTitle(action: Action): string {
  const id = (action as Action & { id?: string }).id
  return String(action.params.label || id || action.type)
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

interface ResolvedAction {
  action: Action
  ability?: Ability
  reach: number
  cost: CombatCost
  harmful: boolean
  runSingle: (ctx: UseContext) => true | string
}

function runWorldAction(
  world: string,
  sheet: string,
  targets: EffectTargetRef[],
  at: Point | null,
  clientDistance: number,
  resolve: (ctx: BattleWorldContext, user: NonNullable<ReturnType<BattleWorldContext['entity']>>) => ResolvedAction
): string {
  const initial = saveInPlay(world, true)
  if (!initial) throw new ToolError('This world has no save in play.')

  const refList = targets.length ? targets : [{ sheet }]
  const targetIds = refList.map((r) => targetIdOf(r)).filter((x): x is string => Boolean(x))
  const mapId = mapOfToken(initial, sheet)
  const outline = mapId ? worlds.mapOutline(world, mapId) : null

  let message = ''
  let autoEngage: { map: string; targetIds: string[]; cost: CombatCost } | null = null

  const extraSheets = [sheet, ...refList.map((r) => r.sheet).filter((s): s is string => Boolean(s && s !== sheet))]
  const extraCreatures = refList.map((r) => r.creature).filter((c): c is string => Boolean(c))
  const extraPlaced = refList.map((r) => r.placed).filter((p): p is PlacedRef => Boolean(p))

  withBattleWorld(
    world,
    (ctx) => {
      const user = ctx.entity(sheet)
      if (!user) throw new ToolError(`${sheet} is not in the game.`)
      const resolved = resolve(ctx, user)

      const activeBattle = ctx.battle?.status === 'active' ? ctx.battle : null
      if (activeBattle) {
        assertTurnActor(activeBattle, sheet, true)
        assertActionCost(activeBattle, resolved.cost)
      }

      const resolvedPairs: { id: string; entity: GameEntity }[] = []
      for (const ref of refList) {
        const tid = targetIdOf(ref) ?? (ref.placed ? placedKey(ref.placed) : sheet)
        const ent = tid === sheet ? user : ctx.entity(tid)
        if (ent) resolvedPairs.push({ id: tid, entity: ent })
      }
      if (!resolvedPairs.length) resolvedPairs.push({ id: sheet, entity: user })

      // In formation combat, distance is always 0 (no grid movement).
      // In Explore mode, check distance & line of sight against the primary non-self target.
      const primary = resolvedPairs[0]
      const primaryIsSelf = primary.id === sheet
      const stand = mapId ? (ctx.save.stand[mapId] ?? {}) : {}
      const userStand = stand[sheet] ?? null
      const userPos = userStand?.at ?? null
      const targetStand = stand[primary.id]
      if (userStand && targetStand && targetStand.layer !== userStand.layer) throw new ToolError('Target is on another map layer.')
      const targetPos = targetStand?.at ?? at
      let dist = activeBattle ? 0 : clientDistance
      if (!activeBattle && outline && userPos && targetPos && !primaryIsSelf) {
        dist = Math.round(pointsDistanceFeet(userPos, targetPos, outline.use.instance.tile.w, ctx.timeDef.tileFeet))
        if (resolved.reach > ctx.timeDef.tileFeet && userStand && !new EngineHeldMap(world, outline).inSight(ctx.save.thingFlags, userStand.layer, userPos, targetPos)) {
          throw new ToolError('Target is behind an obstacle (no line of sight).')
        }
      } else if (primaryIsSelf) {
        dist = 0
      }

      const collected: EffectResult[] = []
      const impacts: BattleActionImpact[] = []
      const hpSnapshots = resolvedPairs.map((p) => p.entity.comp(Body)?.get() ?? 0)

      let done: true | string
      if (resolved.ability) {
        done = resolved.ability.useMany(
          user,
          resolvedPairs.map((p) => p.entity),
          {
            at: targetPos,
            distance: dist,
            collect: (r) => collected.push(r),
            onTarget: (target, idx, targetResults) => {
              if (!target) return
              const pair = resolvedPairs[idx]
              const before = hpSnapshots[idx] ?? 0
              const after = target.comp(Body)?.get() ?? before
              for (let j = idx + 1; j < resolvedPairs.length; j++) {
                if (resolvedPairs[j].entity === target) hpSnapshots[j] = after
              }
              impacts.push(impactFromDelta(pair?.id ?? target.uid, target.name, before, after, targetResults))
            }
          }
        )
      } else {
        const singleResults: EffectResult[] = []
        done = resolved.runSingle({
          user,
          target: primary.entity,
          at: targetPos,
          distance: dist,
          collect: (r) => {
            singleResults.push(r)
            collected.push(r)
          }
        })
        if (done === true) {
          const after = primary.entity.comp(Body)?.get() ?? hpSnapshots[0]
          impacts.push(impactFromDelta(primary.id, primary.entity.name, hpSnapshots[0], after, singleResults))
        }
      }
      if (done !== true) throw new ToolError(done)

      const label = actionTitle(resolved.action)
      const summary = collected.map((c) => c.line).filter(Boolean).join(' ')
      const uniqueTargets = [...new Set(resolvedPairs.filter((p) => p.id !== sheet).map((p) => p.entity.name))]
      message = summary || `${user.name} used ${label}${uniqueTargets.length ? ` on ${uniqueTargets.join(', ')}` : ''}.`

      if (activeBattle) {
        ctx.setBattle(consumeTurnCost(activeBattle, resolved.cost))
        ctx.addLog(sheet, user.name, resolved.harmful ? 'attack' : 'info', message, {
          abilityName: label,
          impacts
        })
      } else if (mapId && resolved.harmful) {
        const hostileIds = [...new Set(targetIds.filter((id) => id !== sheet))]
        if (hostileIds.length) {
          autoEngage = { map: mapId, targetIds: hostileIds, cost: resolved.cost }
        }
      }
    },
    {
      sheets: [...new Set(extraSheets)],
      creatures: [...new Set(extraCreatures)],
      placed: extraPlaced
    }
  )

  if (autoEngage) {
    const eng = autoEngage as { map: string; targetIds: string[]; cost: CombatCost }
    if (!activeBattleOf(saveInPlay(world, false))) {
      startBattle({
        world,
        map: eng.map,
        initiatorId: sheet,
        targetIds: eng.targetIds,
        initialActionSpent: eng.cost
      })
    }
  }

  return message
}

/**
 * Resolves single or multi-target ability use inside a world with strict active-turn gating,
 * action economy checks, Explore-mode distance/LOS checks (skipped in formation battle), and hostile auto-combat.
 */
export function useAbilityInWorld(
  sheet: string,
  ability: string,
  target: EffectTargetRef | null,
  world: string | null,
  at: Point | null,
  clientDistance: number,
  targets?: EffectTargetRef[]
): string {
  const targetList = targets?.length ? targets : target ? [target] : []
  if (!world || !saveInPlay(world, true)) {
    return useAbility(sheet, ability, target, world, at, clientDistance, targetList.length ? targetList : undefined)
  }

  return runWorldAction(world, sheet, targetList, at, clientDistance, (_ctx, user) => {
    const found = usableAbilities(user).find(
      (a) => a.uid === ability || a.id === ability || String(a.params.label ?? '').toLowerCase() === ability.toLowerCase()
    )
    if (!found) throw new ToolError(`${user.name} can't use that now.`)
    return {
      action: found,
      ability: found,
      reach: found.reach(),
      cost: String(found.params.action || 'action') as CombatCost,
      harmful: actionHasGroup(found, HARM),
      runSingle: (useCtx) => found.use(useCtx)
    }
  })
}

/**
 * Resolves usable Inventory/Equipment items on the engine inside combat turn/economy gates.
 */
export function useItemInWorld(
  sheet: string,
  itemKey: string,
  target: EffectTargetRef | null,
  world: string | null,
  at: Point | null
): string {
  if (!world) throw new ToolError('A world save is required to use items.')

  return runWorldAction(world, sheet, target ? [target] : [], at, 0, (_ctx, user) => {
    const item = heldItems(user).find((i) => i.uid === itemKey || i.id === itemKey)
    if (!item) throw new ToolError('Item not found.')
    if (!item.usable()) throw new ToolError(`${actionTitle(item)} cannot be used.`)
    return {
      action: item,
      reach: 0,
      cost: String(item.params.action || 'action') as CombatCost,
      harmful: actionHasGroup(item, HARM),
      runSingle: (useCtx) => item.use(useCtx)
    }
  })
}
