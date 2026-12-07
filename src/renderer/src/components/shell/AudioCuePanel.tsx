import { useEffect, useMemo, useRef, useState } from 'react'
import { CloudRain, Music, Play, Plus, Search, Square, Volume2, X } from 'lucide-react'
import type { AudioChannelAction, AudioChannelCue, SfxCue, StageAudioPatch } from '@shared/audio'
import type { AssetMeta } from '@shared/types'
import { cn } from '../../lib/cn'
import { assetUrl, useData } from '../../store/data'
import { noteFailure } from '../../store/problems'
import { Popover, Slider } from '../ui'

const FADE_PRESETS: readonly { label: string; ms: number }[] = [
  { label: 'Cut', ms: 0 },
  { label: 'Fast', ms: 400 },
  { label: 'Smooth', ms: 1200 }
]

const CHANNEL_ACTIONS: readonly { value: AudioChannelAction; label: string }[] = [
  { value: 'keep', label: 'Keep' },
  { value: 'play', label: 'Play' },
  { value: 'stop', label: 'Silence' }
]

/** Dedicated editor preview player — never clobbers running stage/theme background music. */
export function useAudioPreview() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)

  const stop = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    setPreviewId(null)
  }

  const toggle = (asset: AssetMeta) => {
    if (previewId === asset.id) {
      stop()
      return
    }
    stop()
    const el = new Audio(assetUrl(asset))
    el.volume = 0.75
    el.onended = () => setPreviewId(null)
    audioRef.current = el
    setPreviewId(asset.id)
    void el.play().catch((err) => {
      setPreviewId(null)
      noteFailure('audio', `Could not preview ${asset.name}`)(err)
    })
  }

  useEffect(() => stop, [])

  return { previewId, toggle, stop }
}

/** Searchable visual tile picker for vault audio assets with inline Play/Stop preview. */
export function AudioAssetTilePicker({
  assets,
  selectedId,
  previewId,
  onPreview,
  onPick,
  onClear,
  placeholder = 'Choose audio…',
  trigger
}: {
  assets: readonly AssetMeta[]
  selectedId?: string | null
  previewId: string | null
  onPreview: (asset: AssetMeta) => void
  onPick: (asset: AssetMeta) => void
  onClear?: () => void
  placeholder?: string
  trigger?: React.ReactNode
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return assets
    return assets.filter((a) => a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
  }, [assets, query])

  const selected = selectedId ? assets.find((a) => a.id === selectedId) ?? null : null

  return (
    <Popover
      side="bottom"
      align="start"
      className="w-80 p-2.5"
      trigger={
        trigger ?? (
          <span className="inline-flex h-7 max-w-full items-center gap-1.5 border border-line/55 tone-well-70 px-2.5 font-ui text-[11.5px] text-ink hover:border-accent cursor-pointer">
            <Music className="h-3 w-3 shrink-0 text-accent" />
            <span className="truncate">{selected?.name ?? placeholder}</span>
          </span>
        )
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 border border-line/55 tone-well-80 px-2 py-1">
            <Search className="h-3.5 w-3.5 shrink-0 text-dim" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vault audio…"
              className="w-full bg-transparent font-ui text-[11.5px] text-ink placeholder:text-faint focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-dim hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {selectedId && onClear && (
            <button
              type="button"
              onClick={() => {
                onClear()
                close()
              }}
              className="flex items-center justify-center gap-1.5 border border-alert/45 bg-alert/10 py-1 font-ui text-[11px] font-semibold text-alert hover:bg-alert/20 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Unselect / Clear Track</span>
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="py-4 text-center font-ui text-[11px] text-faint">
              {assets.length === 0
                ? 'No audio files in Data yet. Drop .mp3/.wav/.ogg files into Data.'
                : 'No matching audio tracks.'}
            </div>
          ) : (
            <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto pr-0.5">
              {filtered.map((asset) => {
                const isSelected = asset.id === selectedId
                const isPlaying = previewId === asset.id
                return (
                  <div
                    key={asset.id}
                    className={cn(
                      'flex items-center gap-1.5 border px-2 py-1.5 transition-colors',
                      isSelected
                        ? 'border-accent bg-accent/12 text-ink'
                        : 'border-line/40 tone-well-60 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onPreview(asset)
                      }}
                      title={isPlaying ? 'Stop preview' : 'Preview track'}
                      className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center border cursor-pointer',
                        isPlaying
                          ? 'border-accent bg-accent text-on-accent'
                          : 'border-line/50 tone-panel-80 text-accent hover:border-accent'
                      )}
                    >
                      {isPlaying ? <Square className="h-2.5 w-2.5 fill-current" /> : <Play className="h-2.5 w-2.5 fill-current" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected && onClear) onClear()
                        else onPick(asset)
                        close()
                      }}
                      title={isSelected && onClear ? 'Click to unselect track' : `Select ${asset.name}`}
                      className="min-w-0 flex-1 truncate text-left font-ui text-[11.5px] font-semibold text-ink cursor-pointer"
                    >
                      {asset.name}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </Popover>
  )
}

function ChannelRow({
  label,
  icon,
  cue,
  assets,
  previewId,
  onPreview,
  onChange
}: {
  label: string
  icon: React.ReactNode
  cue: AudioChannelCue | undefined
  assets: readonly AssetMeta[]
  previewId: string | null
  onPreview: (asset: AssetMeta) => void
  onChange: (next: AudioChannelCue | undefined) => void
}) {
  const action: AudioChannelAction = cue?.action ?? 'keep'
  const track = cue?.trackId ? assets.find((a) => a.id === cue.trackId) ?? null : null
  const fadeMs = cue?.fadeMs ?? 1200
  const volume = cue?.volume ?? 1

  const setAction = (nextAction: AudioChannelAction) => {
    if (nextAction === 'keep') {
      onChange(undefined)
      return
    }
    if (nextAction === 'stop') {
      onChange({ action: 'stop', fadeMs })
      return
    }
    onChange({
      action: 'play',
      trackId: cue?.trackId ?? assets[0]?.id,
      fadeMs,
      volume
    })
  }

  return (
    <div className="flex flex-col gap-2 border border-line/45 tone-well-60 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-ui text-[11.5px] font-semibold text-ink">
          {icon}
          {label}
        </span>
        <div className="inline-flex border border-line/50">
          {CHANNEL_ACTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setAction(opt.value)}
              className={cn(
                'px-2.5 py-0.5 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                action === opt.value
                  ? 'bg-accent text-on-accent'
                  : 'tone-panel-80 text-dim hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {action === 'play' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex max-w-full items-center">
              <AudioAssetTilePicker
                assets={assets}
                selectedId={cue?.trackId}
                previewId={previewId}
                onPreview={onPreview}
                onPick={(asset) =>
                  onChange({
                    action: 'play',
                    trackId: asset.id,
                    fadeMs,
                    volume
                  })
                }
                onClear={() => onChange(undefined)}
                placeholder={`Pick ${label.toLowerCase()} track…`}
              />
              {cue?.trackId && (
                <button
                  type="button"
                  title={`Unselect ${label.toLowerCase()} track`}
                  onClick={() => onChange(undefined)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-l-0 border-line/55 tone-panel-80 text-dim hover:border-alert hover:text-alert cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {track && (
              <button
                type="button"
                onClick={() => onPreview(track)}
                title={previewId === track.id ? 'Stop preview' : 'Preview track'}
                className={cn(
                  'inline-flex h-7 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                  previewId === track.id
                    ? 'border-accent bg-accent text-on-accent'
                    : 'border-line/55 tone-panel-80 text-accent hover:border-accent'
                )}
              >
                {previewId === track.id ? (
                  <>
                    <Square className="h-2.5 w-2.5 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Play className="h-2.5 w-2.5 fill-current" /> Preview
                  </>
                )}
              </button>
            )}
            <div className="ml-auto inline-flex items-center gap-1">
              {FADE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      action: 'play',
                      trackId: cue?.trackId,
                      fadeMs: preset.ms,
                      volume
                    })
                  }
                  className={cn(
                    'border px-1.5 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                    fadeMs === preset.ms
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/45 text-dim hover:text-ink'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-ui text-[10.5px] text-dim shrink-0">Level</span>
            <Slider
              value={Math.round(volume * 100)}
              onChange={(v) =>
                onChange({
                  action: 'play',
                  trackId: cue?.trackId,
                  fadeMs,
                  volume: Math.round(v) / 100
                })
              }
              min={5}
              max={100}
            />
            <span className="w-8 text-right font-data text-[10.5px] text-ink shrink-0">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      )}

      {action === 'stop' && (
        <div className="flex items-center justify-between gap-2">
          <span className="font-ui text-[10.5px] text-dim">Fade out timing</span>
          <div className="inline-flex items-center gap-1">
            {FADE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChange({ action: 'stop', fadeMs: preset.ms })}
                className={cn(
                  'border px-1.5 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                  fadeMs === preset.ms
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 text-dim hover:text-ink'
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Shared 3-Channel Audio Panel (Music + Ambience + One-Shot SFX).
 * Usable identically in Storyboards (`Audio` tab & `audio_cue` node), Chat View, and Play View.
 */
export function AudioCuePanel({
  value,
  onChange,
  showSfx = true,
  className
}: {
  value: StageAudioPatch | undefined
  onChange: (next: StageAudioPatch | undefined) => void
  showSfx?: boolean
  className?: string
}) {
  const allAssets = useData((s) => s.assets)
  const audioAssets = useMemo(() => allAssets.filter((a) => a.kind === 'audio'), [allAssets])
  const { previewId, toggle } = useAudioPreview()
  const [selectedSfxIdx, setSelectedSfxIdx] = useState<number | null>(null)

  const patch = value ?? {}
  const sfxList = patch.sfx ?? []

  const commit = (next: StageAudioPatch) => {
    const cleaned: StageAudioPatch = {
      ...(next.music && next.music.action !== 'keep' ? { music: next.music } : {}),
      ...(next.ambience && next.ambience.action !== 'keep' ? { ambience: next.ambience } : {}),
      ...(next.sfx && next.sfx.length > 0 ? { sfx: next.sfx } : {})
    }
    onChange(Object.keys(cleaned).length ? cleaned : undefined)
  }

  const updateSfx = (idx: number, update: Partial<SfxCue>) => {
    commit({
      ...patch,
      sfx: sfxList.map((item, i) => (i === idx ? { ...item, ...update } : item))
    })
  }

  const removeSfx = (idx: number) => {
    commit({
      ...patch,
      sfx: sfxList.filter((_, i) => i !== idx)
    })
    if (selectedSfxIdx === idx) setSelectedSfxIdx(null)
  }

  const activeSfx = selectedSfxIdx !== null ? sfxList[selectedSfxIdx] ?? null : null
  const activeSfxAsset = activeSfx ? audioAssets.find((a) => a.id === activeSfx.trackId) ?? null : null

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <ChannelRow
        label="Music"
        icon={<Music className="h-3.5 w-3.5 text-accent" />}
        cue={patch.music}
        assets={audioAssets}
        previewId={previewId}
        onPreview={toggle}
        onChange={(music) => commit({ ...patch, music })}
      />

      <ChannelRow
        label="Ambience"
        icon={<CloudRain className="h-3.5 w-3.5 text-accent" />}
        cue={patch.ambience}
        assets={audioAssets}
        previewId={previewId}
        onPreview={toggle}
        onChange={(ambience) => commit({ ...patch, ambience })}
      />

      {showSfx && (
        <div className="flex flex-col gap-2 border border-line/45 tone-well-60 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-ui text-[11.5px] font-semibold text-ink">
              <Volume2 className="h-3.5 w-3.5 text-accent" />
              One-Shot SFX
            </span>
            <AudioAssetTilePicker
              assets={audioAssets}
              previewId={previewId}
              onPreview={toggle}
              onPick={(asset) => {
                const next = [...sfxList, { trackId: asset.id, volume: 1 }]
                commit({ ...patch, sfx: next })
                setSelectedSfxIdx(next.length - 1)
              }}
              trigger={
                <span className="inline-flex items-center gap-1 border border-accent/55 bg-accent/12 px-2 py-0.5 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer">
                  <Plus className="h-3 w-3" /> Add SFX
                </span>
              }
            />
          </div>

          {sfxList.length === 0 ? (
            <span className="font-ui text-[10.5px] text-faint">
              No one-shot sound effects attached. Add door slams, thunderclaps, or stingers without interrupting Music or Ambience.
            </span>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {sfxList.map((cue, idx) => {
                  const asset = audioAssets.find((a) => a.id === cue.trackId)
                  const isSelected = selectedSfxIdx === idx
                  return (
                    <div
                      key={`${cue.trackId}-${idx}`}
                      className={cn(
                        'inline-flex items-center gap-1.5 border px-2 py-0.5 font-ui text-[11px]',
                        isSelected
                          ? 'border-accent bg-accent/15 text-ink'
                          : 'border-line/50 tone-panel-80 text-dim hover:border-line hover:text-ink'
                      )}
                    >
                      {asset && (
                        <button
                          type="button"
                          onClick={() => toggle(asset)}
                          title={previewId === asset.id ? 'Stop preview' : 'Preview SFX'}
                          className="text-accent hover:text-ink cursor-pointer"
                        >
                          {previewId === asset.id ? (
                            <Square className="h-2.5 w-2.5 fill-current" />
                          ) : (
                            <Play className="h-2.5 w-2.5 fill-current" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedSfxIdx(isSelected ? null : idx)}
                        className="inline-flex items-center gap-1 cursor-pointer"
                        title="Click to tune delay & volume"
                      >
                        <span className="max-w-[140px] truncate font-semibold text-ink">
                          {asset?.name ?? cue.trackId}
                        </span>
                        {cue.delayMs ? (
                          <span className="font-data text-[10px] text-dim">+{cue.delayMs}ms</span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSfx(idx)}
                        title="Remove SFX"
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>

              {activeSfx && selectedSfxIdx !== null && (
                <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="w-12 font-ui text-[10.5px] text-dim shrink-0">Delay</span>
                    <Slider
                      value={activeSfx.delayMs ?? 0}
                      onChange={(v) => updateSfx(selectedSfxIdx, { delayMs: v > 0 ? Math.round(v) : undefined })}
                      min={0}
                      max={3000}
                      step={50}
                    />
                    <span className="w-12 text-right font-data text-[10.5px] text-ink shrink-0">
                      {activeSfx.delayMs ?? 0}ms
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-12 font-ui text-[10.5px] text-dim shrink-0">Volume</span>
                    <Slider
                      value={Math.round((activeSfx.volume ?? 1) * 100)}
                      onChange={(v) => updateSfx(selectedSfxIdx, { volume: Math.round(v) / 100 })}
                      min={10}
                      max={100}
                    />
                    <span className="w-12 text-right font-data text-[10.5px] text-ink shrink-0">
                      {Math.round((activeSfx.volume ?? 1) * 100)}%
                    </span>
                  </div>
                  {activeSfxAsset && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => toggle(activeSfxAsset)}
                        className="inline-flex items-center gap-1 border border-accent/55 bg-accent/12 px-2 py-0.5 font-ui text-[10.5px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
                      >
                        <Play className="h-2.5 w-2.5 fill-current" /> Test SFX
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
