import { resolveLegacyAudioPatch } from '@shared/audio'
import { evaluateStoryCompare, interpolateStoryVars, nextNodeForPort } from '@shared/game/storyboards'
import { actorHasComponentOrItem } from '@shared/game/storyboards/actorChecks'
import type { RunMood } from '@shared/game/storyboards/run'
import { gameCatalog } from '../../../modules/game/characters'
import { registerRunFrame, registerRunNode } from '../registry'

const MAX_REPEATS = 50

registerRunNode('gate', {
  step(node, rt) {
    const vars = rt.flags()
    const key = node.data.flag?.trim()
    const flagOk = !key || evaluateStoryCompare(vars[key], node.data.op ?? 'is_set', interpolateStoryVars(node.data.expected ?? '', vars))
    const compOk = !node.data.requireComponent || actorHasComponentOrItem(rt.playerGame(), gameCatalog(), node.data.requireComponent)
    const passed = flagOk && compOk
    return { port: passed ? 'pass' : 'blocked', status: passed ? 'pass' : 'fail' }
  }
})

registerRunNode('inverter', {
  step(node, rt) {
    rt.run.frames = [...rt.run.frames, { kind: 'inverter', nodeId: node.id, data: {} }]
    return { port: 'next' }
  }
})
registerRunFrame('inverter', (_frame, status) => ({ status: status === 'pass' ? 'fail' : 'pass' }))

registerRunNode('force_result', {
  step(node, rt) {
    rt.run.frames = [...rt.run.frames, { kind: 'force_result', nodeId: node.id, data: { status: node.data.forceStatus ?? 'pass' } }]
    return { port: 'next' }
  }
})
registerRunFrame('force_result', (frame) => ({ status: frame.data.status === 'fail' ? 'fail' : 'pass' }))

registerRunNode('once', {
  step(node, rt) {
    const key = node.data.onceKey?.trim() || `__once_${rt.board.id}_${node.id}`
    if (rt.flags()[key]) return { port: 'already', status: 'fail' }
    rt.setFlag(key, true)
    return { port: 'first', status: 'pass' }
  }
})

registerRunNode('repeater', {
  step(node, rt) {
    const times = Math.max(1, Math.min(MAX_REPEATS, node.data.repeatCount ?? 2))
    const whileFlag = node.data.whileFlag?.trim() || ''
    const body = nextNodeForPort(rt.board, node.id, 'body')
    if (body && (!whileFlag || Boolean(rt.flags()[whileFlag]))) {
      rt.run.frames = [...rt.run.frames, { kind: 'repeater', nodeId: node.id, data: { remaining: times - 1, whileFlag } }]
      return { goto: body.id }
    }
    return { port: 'done', status: 'pass' }
  }
})
registerRunFrame('repeater', (frame, status, rt) => {
  const remaining = Number(frame.data.remaining) || 0
  const whileFlag = String(frame.data.whileFlag ?? '')
  if (status === 'pass' && remaining > 0 && (!whileFlag || Boolean(rt.flags()[whileFlag]))) {
    const body = nextNodeForPort(rt.board, frame.nodeId, 'body')
    if (body) {
      rt.run.frames = [...rt.run.frames, { ...frame, data: { remaining: remaining - 1, whileFlag } }]
      return { goto: body.id }
    }
  }
  const done = nextNodeForPort(rt.board, frame.nodeId, 'done')
  return done ? { goto: done.id } : { status }
})

registerRunNode('chance', {
  step(node) {
    const hit = Math.random() * 100 < Math.max(0, Math.min(100, node.data.percent ?? 50))
    return { port: hit ? 'hit' : 'miss', status: hit ? 'pass' : 'fail' }
  }
})

registerRunNode('mood_scope', {
  step(node, rt) {
    const d = node.data
    const prev = { mood: rt.run.mood, weather: rt.run.weather }
    if (d.moodPreset) rt.run.mood = { preset: d.moodPreset, strength: d.moodStrength ?? 0.35 }
    if (d.weather !== undefined) rt.run.weather = d.weather && d.weather !== 'clear' ? d.weather : null
    const audio = resolveLegacyAudioPatch(d.audio, d.ambientTrack)
    rt.cue('mood_scope_enter', { scopeId: node.id, ...(audio ? { audio } : {}) })
    const body = nextNodeForPort(rt.board, node.id, 'body')
    if (body) {
      rt.run.frames = [...rt.run.frames, { kind: 'mood_scope', nodeId: node.id, data: prev }]
      return { goto: body.id }
    }
    rt.run.mood = prev.mood
    rt.run.weather = prev.weather
    rt.cue('mood_scope_exit', { scopeId: node.id })
    return { port: 'exit', status: 'pass' }
  }
})
registerRunFrame('mood_scope', (frame, status, rt) => {
  rt.run.mood = (frame.data.mood as RunMood | null) ?? null
  rt.run.weather = typeof frame.data.weather === 'string' ? frame.data.weather : null
  rt.cue('mood_scope_exit', { scopeId: frame.nodeId })
  const exit = nextNodeForPort(rt.board, frame.nodeId, 'exit')
  return exit ? { goto: exit.id } : { status }
})

registerRunNode('cooldown', {
  step(node, rt) {
    const key = `__cd_${node.data.cooldownKey?.trim() || node.id}`
    const mins = Math.max(1, node.data.cooldownMinutes ?? 60)
    const now = rt.save()?.clock?.time ?? Math.floor(Date.now() / 1000)
    const last = Number(rt.flags()[key])
    const ready = !Number.isFinite(last) || last === 0 || now - last >= mins * 60
    if (!ready) return { port: 'cooling', status: 'fail' }
    rt.setFlag(key, now)
    return { port: 'ready', status: 'pass' }
  }
})
