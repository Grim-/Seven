import { useEffect, useMemo, useRef } from 'react'
import {
  CloudRain,
  MessageSquareOff,
  MessageSquareText,
  Music,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX
} from 'lucide-react'
import type { AssetMeta } from '@shared/types'
import type { ThemeSoundEvent } from '@shared/theme'
import { on } from '../../lib/ipc'
import { useApp } from '../../store/app'
import { assetUrl, useData } from '../../store/data'
import { useActiveTheme } from '../../store/themes'
import { cn } from '../../lib/cn'
import { useAgents } from '../../store/agents'
import { useSessions } from '../../store/sessions'
import { speak, stopSpeaking, voicesOn } from '../../lib/speech'
import {
  DEFAULT_AUDIO,
  audioPrefs as prefs,
  clearPlayAudio,
  playSfx,
  setChannelVolumes,
  useAudio
} from '../../store/audio'
import { pause, resume, usePlayer } from '../../store/player'
import { MiniPlayer } from './Player'
import { focusedConversation } from '../../lib/conversation'
import { noteFailure } from '../../store/problems'
import { failed } from '../../lib/notify'
import { Popover, Slider, openMenu, type MenuItem } from '../ui'

export function playSound(assetId: string): void {
  playSfx(assetId)
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

function setVolume(v: number): void {
  useAudio.setState({ volume: v })
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(
    () =>
      void useApp
        .getState()
        .updateSettings({ audio: { ...prefs(), volume: v } })
        .catch(failed('Could not save the volume')),
    400
  )
}

function fadeAudio(audio: HTMLAudioElement, to: number, ms: number): () => void {
  const clampedTo = Math.max(0, Math.min(1, to))
  if (ms <= 16) {
    audio.volume = clampedTo
    return () => undefined
  }
  const from = audio.volume
  const start = performance.now()
  let rafId = 0
  let stopped = false
  const step = () => {
    if (stopped) return
    const t = Math.min(1, (performance.now() - start) / ms)
    audio.volume = Math.max(0, Math.min(1, from + (clampedTo - from) * t))
    if (t < 1) rafId = requestAnimationFrame(step)
  }
  rafId = requestAnimationFrame(step)
  return () => {
    stopped = true
    cancelAnimationFrame(rafId)
  }
}

/**
 * Dual-element smooth crossfading audio channel.
 * Alternates between element A and element B so the outgoing track fades out
 * simultaneously while the incoming track fades in — zero dead-air gap.
 */
function useCrossfadeChannel({
  tracks,
  enabled,
  targetVolume,
  fadeMs,
  skipTick = 0,
  onPlayingName
}: {
  tracks: AssetMeta[]
  enabled: boolean
  targetVolume: number
  fadeMs: number
  skipTick?: number
  onPlayingName: (name: string | null) => void
}): void {
  const key = tracks.map((t) => t.id).join(',')
  const pairRef = useRef<[HTMLAudioElement, HTMLAudioElement] | null>(null)
  const activeSlotRef = useRef<0 | 1>(0)
  const activeTrackIdRef = useRef<string | null>(null)
  const indexRef = useRef(0)
  const lastSkipRef = useRef(skipTick)
  const targetRef = useRef(targetVolume)
  targetRef.current = targetVolume
  const fadeRef = useRef(fadeMs)
  fadeRef.current = fadeMs
  const onPlayingRef = useRef(onPlayingName)
  onPlayingRef.current = onPlayingName
  const activeCancelsRef = useRef<(() => void)[]>([])

  useEffect(() => {
    pairRef.current ??= [new Audio(), new Audio()]
    const pair = pairRef.current
    let cancelled = false
    let gen = 0

    const cancelFades = () => {
      for (const c of activeCancelsRef.current) c()
      activeCancelsRef.current = []
    }

    const fadeOutAndStop = (el: HTMLAudioElement, ms: number) => {
      if (el.paused) return
      const stopFade = fadeAudio(el, 0, ms)
      activeCancelsRef.current.push(stopFade)
      const timer = window.setTimeout(() => {
        el.pause()
        el.currentTime = 0
      }, ms + 30)
      activeCancelsRef.current.push(() => window.clearTimeout(timer))
    }

    const startTrack = async (i: number) => {
      if (!tracks.length || cancelled) return
      indexRef.current = ((i % tracks.length) + tracks.length) % tracks.length
      const track = tracks[indexRef.current]
      const currentSlot = activeSlotRef.current
      const outgoing = pair[currentSlot]

      // If this exact track is already playing on the active slot, keep it seamlessly!
      if (activeTrackIdRef.current === track.id && !outgoing.paused) {
        onPlayingRef.current(track.name)
        return
      }

      const nextSlot: 0 | 1 = currentSlot === 0 ? 1 : 0
      const incoming = pair[nextSlot]
      const ms = Math.max(0, fadeRef.current)

      cancelFades()
      fadeOutAndStop(outgoing, ms)

      activeSlotRef.current = nextSlot
      activeTrackIdRef.current = track.id
      incoming.loop = tracks.length === 1
      incoming.onended = tracks.length > 1 ? () => void startTrack(indexRef.current + 1) : null
      incoming.src = assetUrl(track)
      incoming.volume = ms > 16 ? 0 : Math.max(0, Math.min(1, targetRef.current))
      onPlayingRef.current(track.name)

      const ticket = ++gen
      try {
        await incoming.play()
      } catch (err) {
        if (ticket === gen && !cancelled) {
          noteFailure('audio', `Could not play ${track.name}`)(err)
        }
        return
      }
      if (!cancelled && ticket === gen) {
        const stopFade = fadeAudio(incoming, targetRef.current, ms)
        activeCancelsRef.current.push(stopFade)
      }
    }

    const skipped = skipTick !== lastSkipRef.current
    lastSkipRef.current = skipTick

    if (!enabled || !tracks.length) {
      cancelFades()
      const ms = Math.min(600, Math.max(0, fadeRef.current))
      fadeOutAndStop(pair[0], ms)
      fadeOutAndStop(pair[1], ms)
      activeTrackIdRef.current = null
      onPlayingRef.current(null)
    } else {
      void startTrack(skipped ? indexRef.current + 1 : 0)
    }

    return () => {
      cancelled = true
      cancelFades()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, skipTick])

  useEffect(() => {
    const pair = pairRef.current
    if (!pair) return
    const active = pair[activeSlotRef.current]
    if (active && !active.paused) {
      active.volume = Math.max(0, Math.min(1, targetVolume))
    }
  }, [targetVolume])

  useEffect(() => {
    return () => {
      const pair = pairRef.current
      if (!pair) return
      pair[0].pause()
      pair[1].pause()
    }
  }, [])
}

export function AudioHost() {
  const { theme, ambience } = useActiveTheme()
  const player = usePlayer((s) => s.playing)
  const audioEnabled = useApp((s) => (s.settings?.audio ?? DEFAULT_AUDIO).music) && !player
  const saved = useApp((s) => (s.settings?.audio ?? DEFAULT_AUDIO).volume)
  const live = useAudio((s) => s.volume)
  const skip = useAudio((s) => s.skip)
  const musicTrack = useAudio((s) => s.musicTrack)
  const musicSilenced = useAudio((s) => s.musicSilenced)
  const musicFadeMs = useAudio((s) => s.musicFadeMs)
  const musicVolume = useAudio((s) => s.musicVolume)
  const ambienceTrack = useAudio((s) => s.ambienceTrack)
  const ambienceFadeMs = useAudio((s) => s.ambienceFadeMs)
  const ambienceVolume = useAudio((s) => s.ambienceVolume)
  const assets = useData((s) => s.assets)

  const musicIds = useMemo(() => {
    if (musicSilenced) return []
    if (musicTrack) return [musicTrack]
    return ambience.music ?? theme.music
  }, [musicSilenced, musicTrack, ambience.music, theme.music])

  const musicTracks = useMemo(
    () =>
      musicIds
        .map((id) => assets.find((a) => a.id === id && a.kind === 'audio'))
        .filter((a): a is AssetMeta => a !== undefined),
    [musicIds, assets]
  )

  const ambienceTracks = useMemo(() => {
    if (!ambienceTrack) return []
    const found = assets.find((a) => a.id === ambienceTrack && a.kind === 'audio')
    return found ? [found] : []
  }, [ambienceTrack, assets])

  const master = live ?? saved
  const musicTarget = Math.min(1, master * theme.volume * musicVolume)
  const ambienceTarget = Math.min(1, master * ambienceVolume)

  useCrossfadeChannel({
    tracks: musicTracks,
    enabled: audioEnabled && !musicSilenced,
    targetVolume: musicTarget,
    fadeMs: musicFadeMs,
    skipTick: skip,
    onPlayingName: (name) => useAudio.setState({ playing: name, playingMusic: name })
  })

  useCrossfadeChannel({
    tracks: ambienceTracks,
    enabled: audioEnabled,
    targetVolume: ambienceTarget,
    fadeMs: ambienceFadeMs,
    onPlayingName: (name) => useAudio.setState({ playingAmbience: name })
  })

  useEffect(() => {
    useAudio.setState({ volume: null })
  }, [saved])

  const sounds = theme.sounds
  const soundsRef = useRef(sounds)
  soundsRef.current = sounds
  useEffect(() => {
    const play = (e: ThemeSoundEvent) => {
      const id = soundsRef.current[e]
      if (id) playSound(id)
    }
    const asked = new Set<string>()
    const offs = [
      on('turn.finish', ({ sessionId, message }) => {
        play('reply')
        const sessions = useSessions.getState()
        if (!voicesOn() || sessionId !== focusedConversation()?.sessionId) return
        const agentId = sessions.list.find((x) => x.id === sessionId)?.agentId
        const agent = useAgents.getState().list.find((a) => a.id === agentId)
        if (!agent?.readAloud) return
        const text = message.parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n')
        if (text.trim()) void speak(text, agent.voice ?? null, message.id)
      }),
      on('reminder.fired', () => play('reminder')),
      on('message.part', ({ part }) => {
        if (part.ui?.status === 'pending' && !asked.has(part.ui.id)) {
          asked.add(part.ui.id)
          play('ask')
        }
      })
    ]
    return () => offs.forEach((off) => off())
  }, [])

  return null
}

export function SoundControl() {
  const audio = useApp((s) => s.settings?.audio ?? DEFAULT_AUDIO)
  const live = useAudio((s) => s.volume)
  const playingMusic = useAudio((s) => s.playingMusic)
  const playingAmbience = useAudio((s) => s.playingAmbience)
  const musicVolume = useAudio((s) => s.musicVolume)
  const ambienceVolume = useAudio((s) => s.ambienceVolume)
  const sfxVolume = useAudio((s) => s.sfxVolume)
  const hasOverride = useAudio((s) => Boolean(s.musicTrack || s.ambienceTrack || s.musicSilenced))
  const queueTrack = usePlayer((s) => s.queue[s.index])
  const queuePlaying = usePlayer((s) => s.playing)
  const volume = live ?? audio.volume

  const toggle = () =>
    void useApp
      .getState()
      .updateSettings({ audio: { ...audio, music: !audio.music } })
      .catch(failed('Could not change the music'))
  const toggleSounds = () =>
    void useApp
      .getState()
      .updateSettings({ audio: { ...audio, sounds: !audio.sounds } })
      .catch(failed('Could not change sound effects'))
  const voice = useApp((s) => s.settings?.voice)
  const toggleVoice = () => {
    if (!voice) return
    if (voice.on) stopSpeaking()
    void useApp
      .getState()
      .updateSettings({ voice: { ...voice, on: !voice.on } })
      .catch(failed('Could not change the voice'))
  }

  const activeSound = Boolean((queueTrack && queuePlaying) || (audio.music && (playingMusic || playingAmbience)) || hasOverride)
  const nowPlayingTip = [
    queueTrack ? `Player: ${queueTrack.name}${queuePlaying ? '' : ' (paused)'}` : '',
    audio.music
      ? [playingMusic ? `Music: ${playingMusic}` : '', playingAmbience ? `Ambience: ${playingAmbience}` : ''].filter(Boolean).join(' · ')
      : 'Music muted',
    `Volume ${Math.round(volume * 100)}%`,
    voice?.on ? 'Voices on' : ''
  ]
    .filter(Boolean)
    .join(' · ')

  const quickMenu = (e: React.MouseEvent) => {
    const items: MenuItem[] = [
      { label: audio.music ? 'Mute music' : 'Unmute music', icon: audio.music ? <VolumeX /> : <Music />, onSelect: toggle }
    ]
    if (queueTrack) {
      items.push({
        label: queuePlaying ? 'Pause player' : 'Resume player',
        icon: queuePlaying ? <Pause /> : <Play />,
        onSelect: () => (queuePlaying ? pause() : resume())
      })
    }
    if (audio.music && playingMusic) {
      items.push({
        label: 'Next track',
        icon: <SkipForward />,
        onSelect: () => useAudio.setState((s) => ({ skip: s.skip + 1 }))
      })
    }
    if (voice) {
      items.push({
        label: voice.on ? 'Turn voices off' : 'Turn voices on',
        icon: voice.on ? <MessageSquareOff /> : <MessageSquareText />,
        onSelect: toggleVoice
      })
    }
    items.push({
      label: audio.sounds ? 'Mute sound effects' : 'Enable sound effects',
      icon: <Volume2 />,
      onSelect: toggleSounds
    })
    openMenu(e, 'Audio & Player', items)
  }

  return (
    <Popover
      side="top"
      align="end"
      title={nowPlayingTip}
      trigger={
        <span
          onContextMenu={quickMenu}
          className={cn(
            'relative flex h-6 w-6 items-center justify-center cursor-pointer transition-colors',
            activeSound ? 'text-accent hover:text-ink' : audio.music ? 'text-dim hover:text-ink' : 'text-faint hover:text-ink'
          )}
        >
          {audio.music || queuePlaying ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          {activeSound && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 bg-accent" />}
        </span>
      }
      className="w-72 p-3 normal-case"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">Audio &amp; Player</span>
          <div className="flex items-center gap-1.5">
            {hasOverride && (
              <button
                type="button"
                onClick={clearPlayAudio}
                className="font-ui text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                Reset stage
              </button>
            )}
            <button
              type="button"
              onClick={toggle}
              title={audio.music ? 'Mute music' : 'Unmute music'}
              className={cn(
                'flex h-6 w-6 items-center justify-center border border-line/40 cursor-pointer',
                audio.music ? 'text-accent hover:border-accent' : 'text-faint hover:text-ink'
              )}
            >
              {audio.music ? <Music className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={toggleVoice}
              title={voice?.on ? 'Voices on: agents that read aloud and scenes speak' : 'Voices off'}
              className={cn(
                'flex h-6 w-6 items-center justify-center border border-line/40 cursor-pointer',
                voice?.on ? 'text-accent hover:border-accent' : 'text-faint hover:text-ink'
              )}
            >
              {voice?.on ? <MessageSquareText className="h-3 w-3" /> : <MessageSquareOff className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {queueTrack && (
          <div className="border-b border-line/35 pb-2.5">
            <MiniPlayer layout="menu" />
          </div>
        )}

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Volume2 className="h-3 w-3 text-accent" /> Master
            </span>
            <span className="font-data text-[10.5px] text-dim">{Math.round(volume * 100)}%</span>
          </div>
          <Slider value={Math.round(volume * 100)} onChange={(v) => setVolume(v / 100)} min={0} max={100} />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Music className="h-3 w-3 text-accent" /> Music
            </span>
            <div className="flex items-center gap-1.5">
              <span className="max-w-[125px] truncate font-ui text-[10.5px] text-dim">
                {playingMusic ?? 'Silent'}
              </span>
              {audio.music && playingMusic && (
                <button
                  type="button"
                  title="Next track"
                  onClick={() => useAudio.setState((s) => ({ skip: s.skip + 1 }))}
                  className="text-dim hover:text-ink cursor-pointer"
                >
                  <SkipForward className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Slider
              value={Math.round(musicVolume * 100)}
              onChange={(v) => setChannelVolumes({ musicVolume: v / 100 })}
              min={0}
              max={100}
            />
            <span className="w-8 text-right font-data text-[10.5px] text-dim">
              {Math.round(musicVolume * 100)}%
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <CloudRain className="h-3 w-3 text-accent" /> Ambience
            </span>
            <span className="max-w-[130px] truncate font-ui text-[10.5px] text-dim">
              {playingAmbience ?? 'None'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Slider
              value={Math.round(ambienceVolume * 100)}
              onChange={(v) => setChannelVolumes({ ambienceVolume: v / 100 })}
              min={0}
              max={100}
            />
            <span className="w-8 text-right font-data text-[10.5px] text-dim">
              {Math.round(ambienceVolume * 100)}%
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Volume2 className="h-3 w-3 text-accent" /> One-Shot SFX
            </span>
            <button
              type="button"
              onClick={toggleSounds}
              className={cn(
                'font-ui text-[10.5px] font-semibold cursor-pointer',
                audio.sounds ? 'text-ok' : 'text-dim'
              )}
            >
              {audio.sounds ? 'On' : 'Muted'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Slider
              value={Math.round(sfxVolume * 100)}
              onChange={(v) => setChannelVolumes({ sfxVolume: v / 100 })}
              min={0}
              max={100}
            />
            <span className="w-8 text-right font-data text-[10.5px] text-dim">
              {Math.round(sfxVolume * 100)}%
            </span>
          </div>
        </div>
      </div>
    </Popover>
  )
}
