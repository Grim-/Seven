import { useMemo } from 'react'
import { Play, Plus, Square, Volume2, X } from 'lucide-react'
import type { SfxCue } from '@shared/audio'
import { cn } from '../../lib/cn'
import { useData } from '../../store/data'
import { AudioAssetTilePicker, useAudioPreview } from './AudioCuePanel'

/**
 * Compact inline strip for attaching one or more one-shot SFX cues directly onto
 * an individual Visual Novel dialogue line or Narration beat (with 1-click preview and `×` remove).
 */
export function SfxStrip({
  sfx,
  onChange,
  className
}: {
  sfx: readonly SfxCue[] | undefined
  onChange: (next: SfxCue[] | undefined) => void
  className?: string
}) {
  const allAssets = useData((s) => s.assets)
  const audioAssets = useMemo(() => allAssets.filter((a) => a.kind === 'audio'), [allAssets])
  const { previewId, toggle } = useAudioPreview()
  const list = sfx ?? []

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {list.map((cue, idx) => {
        const asset = audioAssets.find((a) => a.id === cue.trackId)
        return (
          <span
            key={`${cue.trackId}-${idx}`}
            className="inline-flex items-center gap-1 border border-line/55 tone-panel-80 px-1.5 py-0.5 font-ui text-[10.5px] text-ink"
          >
            {asset ? (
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
            ) : (
              <Volume2 className="h-2.5 w-2.5 text-accent" />
            )}
            <span className="max-w-[110px] truncate font-medium">{asset?.name ?? cue.trackId}</span>
            <button
              type="button"
              onClick={() => {
                const next = list.filter((_, i) => i !== idx)
                onChange(next.length ? next : undefined)
              }}
              title="Remove SFX"
              className="text-dim hover:text-alert cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        )
      })}
      <AudioAssetTilePicker
        assets={audioAssets}
        previewId={previewId}
        onPreview={toggle}
        onPick={(asset) => onChange([...list, { trackId: asset.id, volume: 1 }])}
        trigger={
          <span className="inline-flex items-center gap-1 border border-line/45 tone-well-60 px-1.5 py-0.5 font-ui text-[10.5px] text-dim hover:border-accent hover:text-accent cursor-pointer">
            <Plus className="h-2.5 w-2.5" /> SFX
          </span>
        }
      />
    </div>
  )
}
