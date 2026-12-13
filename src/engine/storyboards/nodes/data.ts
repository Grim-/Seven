import { resolveLegacyAudioPatch } from '@shared/audio'
import type { WorldMutation } from '@shared/game/mutations'
import { interpolateStoryVars, resolveVarOps } from '@shared/game/storyboards'
import { applyVarOperation } from '@shared/game/storyboards/actorChecks'
import { registerRunNode } from '../registry'

registerRunNode('set_var', {
  effect(node, rt) {
    let working = { ...rt.run.vars }
    const mutations: WorldMutation[] = []
    for (const op of resolveVarOps(node.data)) {
      const key = op.varName.trim()
      if (!key) continue
      const value = interpolateStoryVars(op.varValue, { ...rt.flags(), ...working })
      const { next, writtenValue } = applyVarOperation(working, key, op.varOp, value)
      working = next
      mutations.push(writtenValue === null ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value: writtenValue })
    }
    rt.run.vars = working
    rt.applyMutations(mutations)
  }
})

registerRunNode('card_swap', {
  effect(node, rt) {
    const give = node.data.cardSwap?.give ?? []
    const take = node.data.cardSwap?.take ?? []
    const parts = [
      give.length ? `Gained cards: ${give.join(', ')}` : '',
      take.length ? `Lost cards: ${take.join(', ')}` : '',
      node.data.caption ? interpolateStoryVars(node.data.caption, rt.flags()) : ''
    ].filter(Boolean)
    if (parts.length) rt.recordBeat(`**Card Swap:** ${parts.join(' · ')}`)
  }
})

registerRunNode('audio_cue', {
  effect(node, rt) {
    const audio = resolveLegacyAudioPatch(node.data.audio, node.data.ambientTrack, node.data.audioAction)
    if (audio) rt.cue('audio', { audio })
  }
})

registerRunNode('chronicle_note', {
  effect(node, rt) {
    rt.recordBeat(interpolateStoryVars(node.data.text || '', rt.flags()))
  }
})

registerRunNode('chat_context', {
  effect(node, rt) {
    const vars = rt.flags()
    const d = node.data
    const ctx = rt.run.chatContext
    rt.run.chatContext = {
      ...ctx,
      ...(d.agentId?.trim() ? { agentId: d.agentId.trim() } : {}),
      ...(d.style?.trim() ? { style: interpolateStoryVars(d.style, vars) } : {}),
      attachRefs: [...new Set([...ctx.attachRefs, ...(d.attachRefs ?? [])])],
      directorNotes: d.directorNote?.trim() ? [...ctx.directorNotes, interpolateStoryVars(d.directorNote, vars)] : ctx.directorNotes
    }
  }
})

registerRunNode('atmosphere', {
  effect(node, rt) {
    const d = node.data
    const audio = resolveLegacyAudioPatch(d.audio, d.ambientTrack)
    if (audio) rt.cue('audio', { audio })
    if (d.weather !== undefined) rt.run.weather = d.weather && d.weather !== 'clear' ? d.weather : null
    if (d.moodPreset !== undefined) {
      rt.run.mood = d.moodPreset && d.moodPreset !== 'none' ? { preset: d.moodPreset, strength: d.moodStrength ?? 0.35 } : null
    }
    rt.run.atmosphere = {
      ...(rt.run.atmosphere ?? {}),
      ...(d.weather !== undefined ? { weather: d.weather } : {}),
      ...(d.moodPreset !== undefined ? { moodPreset: d.moodPreset } : {}),
      ...(d.moodStrength !== undefined ? { moodStrength: d.moodStrength } : {}),
      ...(d.ambientTrack !== undefined ? { ambientTrack: d.ambientTrack } : {}),
      ...(d.effects?.length ? { effects: d.effects } : {}),
      ...(audio ? { audio } : {})
    }
    if (rt.isStandalone) {
      if (rt.run.sessionId) {
        rt.cue('chat_atmosphere', {
          sessionId: rt.run.sessionId,
          weather: d.weather,
          moodPreset: d.moodPreset,
          moodStrength: d.moodStrength,
          ...(d.effects?.length ? { effects: d.effects } : {}),
          ...(audio ? { audio } : {})
        })
      }
      if (d.weather || d.moodPreset) rt.recordBeat(`Atmosphere shifts: ${[d.weather, d.moodPreset].filter(Boolean).join(', ')}`)
      return
    }
    rt.applyMutations([
      {
        kind: 'set_atmosphere',
        weather: d.weather || 'clear',
        ...(d.moodPreset ? { moodPreset: d.moodPreset } : {}),
        ...(d.moodStrength !== undefined ? { moodStrength: d.moodStrength } : {}),
        ...(d.ambientTrack ? { ambientTrack: d.ambientTrack } : {})
      }
    ])
  }
})

registerRunNode('unlock_knowledge', {
  effect(node, rt) {
    const key = node.data.knowledgeKey?.trim()
    const note = node.data.text ? interpolateStoryVars(node.data.text, rt.flags()).trim() : ''
    if (note) rt.recordBeat(`**Discovered:** ${note}`)
    if (key) rt.setFlag(`knowledge_${key}`, true)
    if (note) rt.post('Chronicle', note)
  }
})
