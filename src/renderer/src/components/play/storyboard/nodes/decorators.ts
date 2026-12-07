import { resolveLegacyAudioPatch } from '@shared/audio'
import { evaluateStoryCompare, interpolateStoryVars, nextNodeForPort } from '@shared/game/storyboards'
import { applyStageAudio, setPlayAmbience, setPlayMusic, useAudio } from '../../../../store/audio'
import { registerStoryNode } from '../registry'
import { actorHasComponentOrItem, type ExecutionContext } from '../types'

registerStoryNode({
  kind: 'gate',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const flagKey = node.data.flag?.trim()
    const flagOk =
      !flagKey || evaluateStoryCompare(vars[flagKey], node.data.op ?? 'is_set', interpolateStoryVars(node.data.expected ?? '', vars))
    const compOk =
      !node.data.requireComponent || actorHasComponentOrItem(ctx.host.playerGame, ctx.host.catalog, node.data.requireComponent)
    const passed = flagOk && compOk
    step.advance(passed ? 'pass' : 'blocked', passed ? 'pass' : 'fail')
  }
})

registerStoryNode({
  kind: 'inverter',
  execute(_node, ctx, step) {
    ctx.stack.push({
      unwind(status, _uCtx, uStep) {
        return uStep.passStatus(status === 'pass' ? 'fail' : 'pass')
      }
    })
    step.advance('next')
  }
})

registerStoryNode({
  kind: 'force_result',
  execute(node, ctx, step) {
    const forced = node.data.forceStatus ?? 'pass'
    ctx.stack.push({
      unwind(_status, _uCtx, uStep) {
        return uStep.passStatus(forced)
      }
    })
    step.advance('next')
  }
})

registerStoryNode({
  kind: 'once',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const key = node.data.onceKey?.trim() || `__once_${ctx.board.id}_${node.id}`
    if (!vars[key]) {
      ctx.setFlagValue(key, true)
      step.advance('first', 'pass')
      return
    }
    step.advance('already', 'fail')
  }
})

function pushRepeaterFrame(nodeId: string, remaining: number, whileFlag: string, ctx: ExecutionContext): void {
  ctx.stack.push({
    unwind(status, uCtx, uStep) {
      const flags = uCtx.getMergedFlags()
      const keepFlagOk = !whileFlag || Boolean(flags[whileFlag])
      if (status === 'pass' && remaining > 0 && keepFlagOk) {
        const bodyNext = nextNodeForPort(uCtx.board, nodeId, 'body')
        if (bodyNext) {
          pushRepeaterFrame(nodeId, remaining - 1, whileFlag, uCtx)
          return uStep.goto(bodyNext.id)
        }
      }
      const doneNext = nextNodeForPort(uCtx.board, nodeId, 'done')
      return doneNext ? uStep.goto(doneNext.id) : uStep.passStatus(status)
    }
  })
}

registerStoryNode({
  kind: 'repeater',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const times = Math.max(1, Math.min(50, node.data.repeatCount ?? 2))
    const whileFlag = node.data.whileFlag?.trim() || ''
    const flagOk = !whileFlag || Boolean(vars[whileFlag])
    const bodyNext = nextNodeForPort(ctx.board, node.id, 'body')
    if (flagOk && bodyNext) {
      pushRepeaterFrame(node.id, times - 1, whileFlag, ctx)
      step.goto(bodyNext.id)
      return
    }
    step.advance('done', 'pass')
  }
})

registerStoryNode({
  kind: 'chance',
  execute(node, _ctx, step) {
    const pct = Math.max(0, Math.min(100, node.data.percent ?? 50))
    const hit = Math.random() * 100 < pct
    step.advance(hit ? 'hit' : 'miss', hit ? 'pass' : 'fail')
  }
})

registerStoryNode({
  kind: 'mood_scope',
  execute(node, ctx, step) {
    const audioSnap = useAudio.getState()
    const prevMusic = audioSnap.musicTrack
    const prevSilenced = audioSnap.musicSilenced
    const prevAmbience = audioSnap.ambienceTrack
    const prevMood = ctx.activeMoodScope
    const prevWeather = ctx.activeWeather

    if (node.data.moodPreset) {
      ctx.setActiveMoodScope({ preset: node.data.moodPreset, strength: node.data.moodStrength ?? 0.35 })
    }
    if (node.data.weather !== undefined) {
      ctx.setActiveWeather(node.data.weather && node.data.weather !== 'clear' ? node.data.weather : null)
    }
    const patch = resolveLegacyAudioPatch(node.data.audio, node.data.ambientTrack)
    if (patch) applyStageAudio(patch)

    const restoreAudio = () => {
      setPlayMusic(prevMusic, { silence: prevSilenced })
      setPlayAmbience(prevAmbience)
    }

    const bodyNext = nextNodeForPort(ctx.board, node.id, 'body')
    if (bodyNext) {
      ctx.stack.push({
        unwind(status, uCtx, uStep) {
          uCtx.setActiveMoodScope(prevMood)
          uCtx.setActiveWeather(prevWeather)
          restoreAudio()
          const exitNext = nextNodeForPort(uCtx.board, node.id, 'exit')
          return exitNext ? uStep.goto(exitNext.id) : uStep.passStatus(status)
        }
      })
      step.goto(bodyNext.id)
      return
    }

    ctx.setActiveMoodScope(prevMood)
    ctx.setActiveWeather(prevWeather)
    restoreAudio()
    step.advance('exit', 'pass')
  }
})

registerStoryNode({
  kind: 'cooldown',
  execute(node, ctx, step) {
    const vars = ctx.getMergedFlags()
    const key = `__cd_${node.data.cooldownKey?.trim() || node.id}`
    const mins = Math.max(1, node.data.cooldownMinutes ?? 60)
    const nowSec = ctx.host.save?.clock?.time ?? Math.floor(Date.now() / 1000)
    const lastSec = Number(vars[key])
    const ready = !Number.isFinite(lastSec) || lastSec === 0 || nowSec - lastSec >= mins * 60
    if (ready) {
      ctx.setFlagValue(key, nowSec)
      step.advance('ready', 'pass')
      return
    }
    step.advance('cooling', 'fail')
  }
})
