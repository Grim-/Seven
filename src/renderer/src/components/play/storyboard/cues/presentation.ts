import type { StageAudioPatch } from '@shared/audio'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { applyStageAudio, setPlayAmbience, setPlayMusic, useAudio } from '../../../../store/audio'
import { failed } from '../../../../lib/notify'
import { applyChatAtmosphere } from '../../../backdrop/backdropActions'
import { registerRunCue } from './registry'

interface AudioCue {
  audio?: StageAudioPatch
}

interface MoodScopeCue extends AudioCue {
  scopeId?: string
}

interface ChatAtmosphereCue extends AudioCue {
  sessionId?: string
  weather?: string | null
  moodPreset?: string | null
  moodStrength?: number
  effects?: VisualEffectInstance[]
}

/** What the music and ambience were before a mood scope took over, so leaving it puts them back. */
const scopeAudio = new Map<string, () => void>()

registerRunCue('audio', (data) => {
  applyStageAudio((data as AudioCue).audio)
})

registerRunCue('mood_scope_enter', (data) => {
  const cue = data as MoodScopeCue
  const before = useAudio.getState()
  const music = before.musicTrack
  const silenced = before.musicSilenced
  const ambience = before.ambienceTrack
  if (cue.scopeId) {
    scopeAudio.set(cue.scopeId, () => {
      setPlayMusic(music, { silence: silenced })
      setPlayAmbience(ambience)
    })
  }
  applyStageAudio(cue.audio)
})

registerRunCue('mood_scope_exit', (data) => {
  const { scopeId } = data as MoodScopeCue
  if (!scopeId) return
  const restore = scopeAudio.get(scopeId)
  scopeAudio.delete(scopeId)
  restore?.()
})

registerRunCue('chat_atmosphere', async (data) => {
  const cue = data as ChatAtmosphereCue
  if (!cue.sessionId) return
  await applyChatAtmosphere(cue.sessionId, {
    weather: cue.weather,
    moodPreset: cue.moodPreset,
    moodStrength: cue.moodStrength,
    ...(cue.effects?.length ? { effects: cue.effects } : {}),
    ...(cue.audio ? { audio: cue.audio } : {})
  }).catch(failed('Could not apply chat atmosphere'))
})
