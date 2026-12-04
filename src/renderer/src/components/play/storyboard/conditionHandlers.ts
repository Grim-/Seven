import { evaluateStoryCompare, interpolateStoryVars, type StoryNode } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { openMetaScene } from '../../worldEvents/useMetaScene'
import { useDialogue } from '../dialogue/dialogueStore'
import { actorHasComponentOrItem, readActorStat, type ExecutionContext, type NodeHandler, type StepOutcome } from './types'

const boolOutcome = (matched: boolean): StepOutcome => ({
  type: 'advance',
  port: matched ? 'true' : 'false',
  status: matched ? 'pass' : 'fail'
})

// ── CONDITIONS ──

export class BranchHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim() || ''
    const val = flagKey ? vars[flagKey] : undefined
    const expected = interpolateStoryVars(node.data.expected ?? '', vars)
    const op = node.data.op ?? (expected.trim() ? 'eq' : 'is_set')
    return boolOutcome(evaluateStoryCompare(val, op, expected))
  }
}

export class CompoundCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const vars = ctx.getMergedFlags()
    const rules = node.data.rules ?? []
    const logic = node.data.logicOp ?? 'and'
    const evalRule = (r: { flag: string; op: NonNullable<StoryNode['data']['op']>; expected: string }) =>
      evaluateStoryCompare(vars[r.flag.trim()], r.op, interpolateStoryVars(r.expected, vars))
    const matched = logic === 'and' ? rules.every(evalRule) : logic === 'or' ? rules.some(evalRule) : !rules.every(evalRule)
    return boolOutcome(matched)
  }
}

export class HasComponentHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    return boolOutcome(actorHasComponentOrItem(ctx.host.playerGame, ctx.host.catalog, node.data.requireComponent, node.data.itemId))
  }
}

export class StatCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const statVal = readActorStat(ctx.host.playerGame, ctx.host.catalog, node.data.statKey || 'hp_pct')
    return boolOutcome(evaluateStoryCompare(statVal, node.data.op ?? 'gte', String(node.data.threshold ?? 0)))
  }
}

export class LocationCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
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
    return boolOutcome(placeOk && mapOk && regionOk)
  }
}

export class TimeWeatherCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const phaseOk = !node.data.dayPhase || node.data.dayPhase === ctx.host.dayPhase
    const currentWeather = ctx.host.save?.atmosphere?.weather ?? 'clear'
    const weatherOk =
      !node.data.weather?.trim() || currentWeather.toLowerCase() === node.data.weather.trim().toLowerCase()
    return boolOutcome(phaseOk && weatherOk)
  }
}

export class FactionCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome | Promise<StepOutcome> {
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
      return boolOutcome(evaluateFaction(localFaction))
    }

    return engine('factions.get', { id: factionId, world: ctx.host.world, layer: 'play' })
      .then((fetched) => boolOutcome(evaluateFaction(fetched)))
      .catch(() => boolOutcome(false))
  }
}

export class ActorStatusCheckHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const { save, playerSheet } = ctx.host
    const ref = node.data.actorRef?.trim() || ''
    const status = node.data.actorStatus ?? 'alive'
    const npcState = ref ? save?.npcs?.[ref] : undefined
    const inParty = Boolean(ref && save?.party?.includes(ref))
    const playerWhere = playerSheet ? save?.characters?.[playerSheet]?.where : ''
    const actorWhere = ref ? save?.characters?.[ref]?.where : ''
    const isDead = Boolean(npcState?.dead)

    let matched = false
    if (status === 'dead') matched = isDead
    else if (status === 'alive') matched = Boolean(ref) && !isDead
    else if (status === 'in_party') matched = inParty
    else if (status === 'present') matched = inParty || Boolean(playerWhere && actorWhere && playerWhere === actorWhere)
    return boolOutcome(matched)
  }
}

// ── OUTPUT / HANDOFF LEAFS ──

export class ChatHandoffHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    const insideSubGraph = ctx.stack.some((f) => f.kind === 'sub_storyboard')
    if (insideSubGraph) {
      if (node.data.openingPrompt?.trim()) {
        ctx.recordBeat(interpolateStoryVars(node.data.openingPrompt, ctx.getMergedFlags()))
      }
      return { type: 'unwind', status: 'pass' }
    }
    ctx.fireChatHandoff(node)
    return { type: 'halt' }
  }
}

export class DialogueHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    if (ctx.isStandalone) {
      if (node.data.openingLine) {
        ctx.recordBeat(`${node.title}: "${interpolateStoryVars(node.data.openingLine, ctx.getMergedFlags())}"`)
      }
      return { type: 'advance', port: 'next' }
    }
    const speaker = node.data.speakerRef?.trim() || null
    ctx.completeAndExit()
    useDialogue.getState().openConversation(speaker, node.title || speaker)
    return { type: 'halt' }
  }
}

export class MetaEventHandler implements NodeHandler {
  execute(node: StoryNode, ctx: ExecutionContext): StepOutcome {
    if (ctx.isStandalone) return { type: 'advance', port: 'next' }
    const eventId = node.data.eventId?.trim()
    ctx.completeAndExit()
    if (eventId) {
      void openMetaScene(ctx.host.world, eventId).catch(failed('Could not open Meta-Event'))
    }
    return { type: 'halt' }
  }
}