import { dayPartsOf, dayPhaseFromSeconds, test as testCondition } from '@shared/game/core'
import { findClock } from '../../worlds/time'
import { weatherAround } from '../../worlds/weather'
import { conditionLeafMetas, makeConditionContext } from '@shared/game/rules/conditions'
import {
  evaluateStoryCompare,
  interpolateStoryVars,
  resolveDynamicActorSheet,
  type StoryCompareOp,
  type StoryNode
} from '@shared/game/storyboards'
import { actorHasComponentOrItem, readActorStat } from '@shared/game/storyboards/actorChecks'
import { gameCatalog } from '../../../modules/game/characters'
import { factions } from '../../factions/store'
import { noteFailure } from '../../util/report'
import { rollStoryScrollCheck } from '../../worlds/storyboards'
import type { RunContext } from '../context'
import { registerRunNode, type StepResult } from '../registry'

const bool = (matched: boolean): StepResult => ({ port: matched ? 'true' : 'false', status: matched ? 'pass' : 'fail' })

for (const meta of conditionLeafMetas()) {
  registerRunNode(`cond_${meta.kind}` as StoryNode['kind'], {
    step(node, rt) {
      const self = rt.playerEntity()
      if (!node.data.condition || !self) return bool(false)
      const flags = rt.flags()
      return bool(testCondition(node.data.condition, makeConditionContext(self, { flags, payload: flags, seed: `${rt.board.id}:${node.id}` })))
    }
  })
}

registerRunNode('branch', {
  step(node, rt) {
    const vars = rt.flags()
    const key = node.data.flag?.trim() || ''
    const expected = interpolateStoryVars(node.data.expected ?? '', vars)
    const op = node.data.op ?? (expected.trim() ? 'eq' : 'is_set')
    return bool(evaluateStoryCompare(key ? vars[key] : undefined, op, expected))
  }
})

const LOGIC: ReadonlyMap<string, (results: boolean[]) => boolean> = new Map<string, (results: boolean[]) => boolean>([
  ['and', (r) => r.every(Boolean)],
  ['or', (r) => r.some(Boolean)],
  ['not', (r) => !r.every(Boolean)]
])

registerRunNode('compound_check', {
  step(node, rt) {
    const vars = rt.flags()
    const results = (node.data.rules ?? []).map((r: { flag: string; op: StoryCompareOp; expected: string }) =>
      evaluateStoryCompare(vars[r.flag.trim()], r.op, interpolateStoryVars(r.expected, vars))
    )
    const evaluate = LOGIC.get(node.data.logicOp ?? 'and') ?? LOGIC.get('not')!
    return bool(evaluate(results))
  }
})

registerRunNode('has_component', {
  step: (node, rt) => bool(actorHasComponentOrItem(rt.playerGame(), gameCatalog(), node.data.requireComponent, node.data.itemId))
})

registerRunNode('stat_check', {
  step(node, rt) {
    const value = readActorStat(rt.playerGame(), gameCatalog(), node.data.statKey || 'hp_pct')
    return bool(evaluateStoryCompare(value, node.data.op ?? 'gte', String(node.data.threshold ?? 0)))
  }
})

registerRunNode('location_check', {
  step(node, rt) {
    const save = rt.save()
    const player = rt.playerSheet()
    const vars = rt.flags()
    const playerWhere = player ? (save?.characters?.[player]?.where ?? '') : ''
    const activeMaps = Object.entries(save?.stand ?? {})
      .filter(([, stands]) => (player ? Boolean(stands[player]) : Object.keys(stands).length > 0))
      .map(([map]) => map)
    const place = node.data.placeKey?.trim()
    const map = node.data.mapId?.trim()
    const region = node.data.regionKey?.trim()
    const placeOk = !place || playerWhere === place
    const mapOk = !map || activeMaps.includes(map)
    const regionOk = !region || String(vars.current_region ?? '') === region || playerWhere.includes(region)
    return bool(placeOk && mapOk && regionOk)
  }
})

registerRunNode('time_weather_check', {
  step(node, rt) {
    const save = rt.save()
    const clock = save ? findClock(save) : null
    const phaseOk = !node.data.dayPhase || (save && clock ? node.data.dayPhase === dayPhaseFromSeconds(save.clock.time, dayPartsOf(clock)) : false)
    const want = node.data.weather?.trim()
    const weatherOk = !want || weatherAround(rt.world, save, rt.playerSheet()).toLowerCase() === want.toLowerCase()
    return bool(phaseOk && weatherOk)
  }
})

function factionOf(rt: RunContext, id: string): { defaultStance?: string; power?: number } | null {
  const local = rt.save()?.factions?.[id]
  if (local || rt.isStandalone) return local ?? null
  return factions.find(id, rt.world, 'play')
}

registerRunNode('faction_check', {
  step(node, rt) {
    const id = node.data.factionId?.trim() || ''
    const f = id ? factionOf(rt, id) : null
    const stanceOk = !node.data.stance?.trim() || f?.defaultStance === node.data.stance.trim()
    const powerOk = node.data.minPower === undefined || (f?.power ?? 50) >= node.data.minPower
    return bool(stanceOk && powerOk)
  }
})

interface ActorStatusInfo {
  ref: string
  isDead: boolean
  inParty: boolean
  samePlace: boolean
}

const ACTOR_STATUS: ReadonlyMap<string, (info: ActorStatusInfo) => boolean> = new Map<string, (info: ActorStatusInfo) => boolean>([
  ['dead', ({ isDead }) => isDead],
  ['alive', ({ ref, isDead }) => Boolean(ref) && !isDead],
  ['in_party', ({ inParty }) => inParty],
  ['present', ({ inParty, samePlace }) => inParty || samePlace]
])

registerRunNode('actor_status_check', {
  step(node, rt) {
    const save = rt.save()
    const player = rt.playerSheet()
    const ref = resolveDynamicActorSheet(node.data.actorRef?.trim() || '', { playerSheet: player, party: save?.party, flags: rt.flags(), seed: node.id }) || ''
    const check = ACTOR_STATUS.get(node.data.actorStatus ?? 'alive')
    const playerWhere = player ? save?.characters?.[player]?.where : ''
    const actorWhere = ref ? save?.characters?.[ref]?.where : ''
    return bool(
      check
        ? check({
            ref,
            isDead: Boolean(ref ? save?.npcs?.[ref]?.dead : false),
            inParty: Boolean(ref && (save?.party?.includes(ref) || ref === player)),
            samePlace: Boolean(ref && (ref === player || (playerWhere && actorWhere && playerWhere === actorWhere)))
          })
        : false
    )
  }
})

registerRunNode('char_save_roll', {
  step(node, rt) {
    const vars = rt.flags()
    const checkId = node.data.checkId?.trim() || 'dexterity'
    const dc = node.data.dc ?? 13
    const actor = (rt.targets(node.data.actorRef || '@player', node.id)[0] ?? rt.playerSheet() ?? '').replace(/^@sheet:/, '').trim()
    if (actor) rt.addRef(`@sheet:${actor}`)
    let res: ReturnType<typeof rollStoryScrollCheck>
    try {
      res = rollStoryScrollCheck({ world: rt.world, actorSheet: actor, checkId, dc })
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not roll ${checkId} for "${node.title}"`)
      return { port: 'fail', status: 'fail' }
    }
    const note = res.passed
      ? node.data.passNote ? interpolateStoryVars(node.data.passNote, vars) : ''
      : node.data.failNote ? interpolateStoryVars(node.data.failNote, vars) : ''
    rt.recordBeat(
      `**Saving Throw (${res.label} DC ${res.dc}):** ${actor ? `@sheet:${actor}` : 'Actor'} rolled ${res.total} — **${res.passed ? 'Saved' : 'Failed'}**${note ? ` · ${note}` : ''}`
    )
    return { port: res.passed ? 'pass' : 'fail', status: res.passed ? 'pass' : 'fail' }
  }
})
