import { GameEntity, test as testCondition } from '@shared/game/core'
import { whereIs } from '@shared/game/crossing'
import { weatherAt } from '@shared/game/mapWeather'
import { conditionLeafMetas, makeConditionContext } from '@shared/game/rules/conditions'
import {
  evaluateStoryCompare,
  interpolateStoryVars,
  resolveDynamicActorSheet,
  type StoryNode
} from '@shared/game/storyboards'
import { engine } from '../../../../lib/ipc'
import { noteFailure } from '../../../../store/problems'
import { registerStoryNode } from '../registry'
import { actorHasComponentOrItem, readActorStat, type ExecutionContext, type StepControl } from '../types'

const advanceBool = (step: StepControl, matched: boolean): void =>
  step.advance(matched ? 'true' : 'false', matched ? 'pass' : 'fail')

function sharedConditionPasses(node: StoryNode, ctx: ExecutionContext): boolean {
  const def = node.data.condition
  if (!def) return false
  const { playerGame, catalog } = ctx.host
  if (!playerGame || !catalog) return false
  const flags = ctx.getMergedFlags()
  return testCondition(
    def,
    makeConditionContext(GameEntity.fromRecord(playerGame, catalog), {
      flags,
      payload: flags,
      seed: `${ctx.board.id}:${node.id}`
    })
  )
}

for (const meta of conditionLeafMetas()) {
  registerStoryNode({
    kind: `cond_${meta.kind}` as StoryNode['kind'],
    execute(node, ctx, step) {
      advanceBool(step, sharedConditionPasses(node, ctx))
    }
  })
}

const LOGIC_EVALUATORS = new Map<
  string,
  <T>(rules: T[], fn: (rule: T) => boolean) => boolean
>([
  ['and', (rules, fn) => rules.every(fn)],
  ['or', (rules, fn) => rules.some(fn)],
  ['not', (rules, fn) => !rules.every(fn)]
])

const ACTOR_STATUS_CHECKS = new Map<
  string,
  (info: { ref: string; isDead: boolean; inParty: boolean; samePlace: boolean }) => boolean
>([
  ['dead', ({ isDead }) => isDead],
  ['alive', ({ ref, isDead }) => Boolean(ref) && !isDead],
  ['in_party', ({ inParty }) => inParty],
  ['present', ({ inParty, samePlace }) => inParty || samePlace]
])

registerStoryNode({
  kind: 'branch',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim() || ''
    const val = flagKey ? vars[flagKey] : undefined
    const expected = interpolateStoryVars(node.data.expected ?? '', vars)
    const op = node.data.op ?? (expected.trim() ? 'eq' : 'is_set')
    advanceBool(step, evaluateStoryCompare(val, op, expected))
  }
})

registerStoryNode({
  kind: 'compound_check',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const rules = node.data.rules ?? []
    const evaluator = LOGIC_EVALUATORS.get(node.data.logicOp ?? 'and') ?? LOGIC_EVALUATORS.get('not')!
    const matched = evaluator(
      rules,
      (r: { flag: string; op: NonNullable<StoryNode['data']['op']>; expected: string }) =>
        evaluateStoryCompare(vars[r.flag.trim()], r.op, interpolateStoryVars(r.expected, vars))
    )
    advanceBool(step, matched)
  }
})

registerStoryNode({
  kind: 'has_component',
  execute(node, ctx, step) {
    advanceBool(
      step,
      actorHasComponentOrItem(ctx.host.playerGame, ctx.host.catalog, node.data.requireComponent, node.data.itemId)
    )
  }
})

registerStoryNode({
  kind: 'stat_check',
  execute(node, ctx, step) {
    const statVal = readActorStat(ctx.host.playerGame, ctx.host.catalog, node.data.statKey || 'hp_pct')
    advanceBool(step, evaluateStoryCompare(statVal, node.data.op ?? 'gte', String(node.data.threshold ?? 0)))
  }
})

registerStoryNode({
  kind: 'location_check',
  execute(node, ctx, step) {
    const { save, playerSheet } = ctx.host
    const vars = ctx.getMergedFlags()
    const playerWhere = playerSheet ? (save?.characters?.[playerSheet]?.where ?? '') : ''
    const activeMaps = Object.entries(save?.stand ?? {})
      .filter(([, stands]) => (playerSheet ? Boolean(stands[playerSheet]) : Object.keys(stands).length > 0))
      .map(([mapKey]) => mapKey)
    const placeOk = !node.data.placeKey?.trim() || playerWhere === node.data.placeKey.trim()
    const mapOk = !node.data.mapId?.trim() || activeMaps.includes(node.data.mapId.trim())
    const regionOk =
      !node.data.regionKey?.trim() ||
      String(vars.current_region ?? '') === node.data.regionKey.trim() ||
      playerWhere.includes(node.data.regionKey.trim())
    advanceBool(step, placeOk && mapOk && regionOk)
  }
})

registerStoryNode({
  kind: 'time_weather_check',
  execute(node, ctx, step) {
    const phaseOk = !node.data.dayPhase || node.data.dayPhase === ctx.host.dayPhase
    const { save, playerSheet } = ctx.host
    const currentWeather = weatherAt(save, save && playerSheet ? whereIs(save, playerSheet) : null)
    const weatherOk =
      !node.data.weather?.trim() || currentWeather.toLowerCase() === node.data.weather.trim().toLowerCase()
    advanceBool(step, phaseOk && weatherOk)
  }
})

registerStoryNode({
  kind: 'faction_check',
  async execute(node, ctx, step) {
    const factionId = node.data.factionId?.trim() || ''
    const wantedStance = node.data.stance?.trim()
    const minPower = node.data.minPower
    const localFaction = factionId ? ctx.host.save?.factions?.[factionId] : undefined

    const evaluateFaction = (f: { defaultStance?: string; power?: number } | null | undefined) => {
      const stanceOk = !wantedStance || f?.defaultStance === wantedStance
      const powerOk = minPower === undefined || (f?.power ?? 50) >= minPower
      return stanceOk && powerOk
    }

    if (localFaction || ctx.isStandalone || !factionId) {
      advanceBool(step, evaluateFaction(localFaction))
      return
    }

    try {
      const fetched = await engine('factions.get', { id: factionId, world: ctx.host.world, layer: 'play' })
      advanceBool(step, evaluateFaction(fetched))
    } catch (err) {
      noteFailure('storyboard', `Could not check faction "${factionId}"`)(err)
      advanceBool(step, false)
    }
  }
})

registerStoryNode({
  kind: 'actor_status_check',
  execute(node, ctx, step) {
    const { save, playerSheet } = ctx.host
    const rawRef = node.data.actorRef?.trim() || ''
    const ref =
      resolveDynamicActorSheet(rawRef, {
        playerSheet,
        party: save?.party,
        flags: ctx.getMergedFlags(),
        seed: node.id
      }) || ''
    const check = ACTOR_STATUS_CHECKS.get(node.data.actorStatus ?? 'alive')
    const playerWhere = playerSheet ? save?.characters?.[playerSheet]?.where : ''
    const actorWhere = ref ? save?.characters?.[ref]?.where : ''
    const matched = check
      ? check({
        ref,
        isDead: Boolean(ref ? save?.npcs?.[ref]?.dead : false),
        inParty: Boolean(ref && (save?.party?.includes(ref) || ref === playerSheet)),
        samePlace: Boolean(ref && (ref === playerSheet || (playerWhere && actorWhere && playerWhere === actorWhere)))
      })
      : false
    advanceBool(step, matched)
  }
})
