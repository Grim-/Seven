import { create } from 'zustand'
import type { StageAudioPatch } from '@shared/audio'
import type { AudioPrefs } from '@shared/types'
import { useApp } from './app'
import { assetUrl, useData } from './data'
import { noteFailure } from './problems'

export const DEFAULT_AUDIO: AudioPrefs = { music: true, sounds: true, volume: 0.6 }

interface AudioState {
  volume: number | null
  /** Display name of currently playing Music track (kept in sync with `playingMusic`). */
  playing: string | null
  playingMusic: string | null
  playingAmbience: string | null
  skip: number
  /** Legacy alias kept in sync with `musicTrack`. */
  playTrack: string | null
  /** Explicit Play/Stage Music override asset ID. */
  musicTrack: string | null
  /** When true, explicitly silences Music (including theme background music) until cleared or replaced. */
  musicSilenced: boolean
  musicFadeMs: number
  musicVolume: number
  /** Independent looping Ambience channel asset ID (runs concurrently with Music). */
  ambienceTrack: string | null
  ambienceFadeMs: number
  ambienceVolume: number
  /** Independent mixer multiplier for One-Shot SFX (0..1). */
  sfxVolume: number
}

export const useAudio = create<AudioState>(() => ({
  volume: null,
  playing: null,
  playingMusic: null,
  playingAmbience: null,
  skip: 0,
  playTrack: null,
  musicTrack: null,
  musicSilenced: false,
  musicFadeMs: 900,
  musicVolume: 1,
  ambienceTrack: null,
  ambienceFadeMs: 900,
  ambienceVolume: 1,
  sfxVolume: 1
}))

export function audioPrefs(): AudioPrefs {
  return useApp.getState().settings?.audio ?? DEFAULT_AUDIO
}

export function volumeNow(): number {
  return useAudio.getState().volume ?? audioPrefs().volume
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

export function setPlayMusic(
  trackId: string | null,
  opts?: { fadeMs?: number; volume?: number; silence?: boolean }
): void {
  const next = trackId?.trim() || null
  const silenced = next ? false : Boolean(opts?.silence)
  const cur = useAudio.getState()
  const nextFade = opts?.fadeMs !== undefined ? Math.max(0, opts.fadeMs) : cur.musicFadeMs
  const nextVol = opts?.volume !== undefined ? clamp01(opts.volume) : cur.musicVolume
  if (
    cur.musicTrack === next &&
    cur.musicSilenced === silenced &&
    cur.musicFadeMs === nextFade &&
    cur.musicVolume === nextVol
  ) {
    return
  }
  useAudio.setState({
    musicTrack: next,
    playTrack: next,
    musicSilenced: silenced,
    musicFadeMs: nextFade,
    musicVolume: nextVol
  })
}

export function setPlayAmbience(
  trackId: string | null,
  opts?: { fadeMs?: number; volume?: number }
): void {
  const next = trackId?.trim() || null
  const cur = useAudio.getState()
  const nextFade = opts?.fadeMs !== undefined ? Math.max(0, opts.fadeMs) : cur.ambienceFadeMs
  const nextVol = opts?.volume !== undefined ? clamp01(opts.volume) : cur.ambienceVolume
  if (cur.ambienceTrack === next && cur.ambienceFadeMs === nextFade && cur.ambienceVolume === nextVol) {
    return
  }
  useAudio.setState({
    ambienceTrack: next,
    ambienceFadeMs: nextFade,
    ambienceVolume: nextVol
  })
}

export function setChannelVolumes(patch: {
  musicVolume?: number
  ambienceVolume?: number
  sfxVolume?: number
}): void {
  const next: Partial<AudioState> = {}
  if (patch.musicVolume !== undefined) next.musicVolume = clamp01(patch.musicVolume)
  if (patch.ambienceVolume !== undefined) next.ambienceVolume = clamp01(patch.ambienceVolume)
  if (patch.sfxVolume !== undefined) next.sfxVolume = clamp01(patch.sfxVolume)
  if (Object.keys(next).length) useAudio.setState(next)
}

/** Releases Play/Storyboard audio overrides cleanly back to theme/app defaults. */
export function clearPlayAudio(): void {
  useAudio.setState({
    musicTrack: null,
    playTrack: null,
    musicSilenced: false,
    ambienceTrack: null
  })
}

/** Thin backwards-compatible alias for setting the Music channel override. */
export function setPlayAudioTrack(trackId: string | null): void {
  setPlayMusic(trackId)
}

/**
 * Overlapping fire-and-forget One-Shot SFX bus.
 * Respects `audioPrefs().sounds`, master volume, and `sfxVolume` mixer slider.
 * Returns a cancel handle that aborts pending delayed playback and stops the clip.
 */
export function playSfx(
  assetId: string,
  opts?: { volume?: number; delayMs?: number }
): () => void {
  const cleanId = assetId.trim()
  if (!cleanId || !audioPrefs().sounds) return () => undefined
  const asset = useData.getState().assets.find((a) => a.id === cleanId && a.kind === 'audio')
  if (!asset) return () => undefined

  let cancelled = false
  let audioEl: HTMLAudioElement | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const trigger = () => {
    if (cancelled || !audioPrefs().sounds) return
    const el = new Audio(assetUrl(asset))
    const master = volumeNow()
    const bus = useAudio.getState().sfxVolume
    const cueVol = opts?.volume !== undefined ? clamp01(opts.volume) : 1
    el.volume = clamp01(master * bus * cueVol)
    audioEl = el
    void el.play().catch(noteFailure('audio', `Could not play SFX ${asset.name}`))
  }

  const delay = Math.max(0, opts?.delayMs ?? 0)
  if (delay > 0) {
    timer = setTimeout(trigger, delay)
  } else {
    trigger()
  }

  return () => {
    cancelled = true
    if (timer) clearTimeout(timer)
    if (audioEl) {
      audioEl.pause()
      audioEl.src = ''
      audioEl = null
    }
  }
}

/**
 * Applies Music (`play`/`stop`/`keep`), Ambience (`play`/`stop`/`keep`), and fires all
 * one-shot `sfx[]` cues in one atomic call. Returns a cleanup function that cancels any
 * unplayed delayed SFX if the caller advances or unmounts early.
 */
export function applyStageAudio(patch: StageAudioPatch | undefined | null): () => void {
  if (!patch) return () => undefined

  if (patch.music) {
    if (patch.music.action === 'play' && patch.music.trackId) {
      setPlayMusic(patch.music.trackId, {
        fadeMs: patch.music.fadeMs,
        volume: patch.music.volume
      })
    } else if (patch.music.action === 'stop') {
      setPlayMusic(null, { fadeMs: patch.music.fadeMs, silence: true })
    }
  }

  if (patch.ambience) {
    if (patch.ambience.action === 'play' && patch.ambience.trackId) {
      setPlayAmbience(patch.ambience.trackId, {
        fadeMs: patch.ambience.fadeMs,
        volume: patch.ambience.volume
      })
    } else if (patch.ambience.action === 'stop') {
      setPlayAmbience(null, { fadeMs: patch.ambience.fadeMs })
    }
  }

  const cancels: (() => void)[] = []
  if (patch.sfx?.length) {
    for (const cue of patch.sfx) {
      cancels.push(playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs }))
    }
  }

  return () => {
    for (const cancel of cancels) cancel()
  }
}
