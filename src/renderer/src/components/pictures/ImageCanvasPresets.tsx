import { useMemo, useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { NumberField, Segmented } from '../ui'
import { cn } from '../../lib/cn'

type ResolutionTier = 512 | 768 | 1024

interface AspectRatioPreset {
  id: string
  label: string
  ratioW: number
  ratioH: number
  boxW: number
  boxH: number
}

const ASPECT_RATIOS: AspectRatioPreset[] = [
  { id: '1:1', label: '1:1', ratioW: 1, ratioH: 1, boxW: 14, boxH: 14 },
  { id: '4:3', label: '4:3', ratioW: 4, ratioH: 3, boxW: 16, boxH: 12 },
  { id: '3:4', label: '3:4', ratioW: 3, ratioH: 4, boxW: 12, boxH: 16 },
  { id: '16:9', label: '16:9', ratioW: 16, ratioH: 9, boxW: 18, boxH: 10 },
  { id: '9:16', label: '9:16', ratioW: 9, ratioH: 16, boxW: 10, boxH: 18 }
]

const TIER_OPTIONS: { value: string; label: string }[] = [
  { value: '512', label: '512' },
  { value: '768', label: '768' },
  { value: '1024', label: '1024' }
]

function round64(n: number): number {
  return Math.max(64, Math.min(4096, Math.round(n / 64) * 64))
}

function dimsForAspect(preset: AspectRatioPreset, tier: ResolutionTier): { w: number; h: number } {
  const area = tier * tier
  const scale = Math.sqrt(area / (preset.ratioW * preset.ratioH))
  return {
    w: round64(preset.ratioW * scale),
    h: round64(preset.ratioH * scale)
  }
}

function inferTier(w: number, h: number): ResolutionTier {
  const avg = Math.sqrt(w * h)
  if (avg <= 640) return 512
  if (avg <= 896) return 768
  return 1024
}

export function ImageCanvasPresets({
  width,
  height,
  onChange
}: {
  width: number
  height: number
  onChange: (w: number, h: number) => void
}) {
  const [showCustomSize, setShowCustomSize] = useState(false)
  const activeTier = inferTier(width, height)
  const activeRatioId = useMemo(() => {
    const ratio = width / Math.max(1, height)
    return ASPECT_RATIOS.find((p) => Math.abs(p.ratioW / p.ratioH - ratio) < 0.08)?.id ?? null
  }, [width, height])

  const applyRatio = (preset: AspectRatioPreset) => {
    const next = dimsForAspect(preset, activeTier)
    onChange(next.w, next.h)
  }

  const applyTier = (tierStr: string) => {
    const tier = Number(tierStr) as ResolutionTier
    const matched = ASPECT_RATIOS.find((p) => p.id === activeRatioId) ?? ASPECT_RATIOS[0]
    const next = dimsForAspect(matched, tier)
    onChange(next.w, next.h)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[10px] font-bold caps-8 text-dim">Canvas</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Click to enter exact custom pixel dimensions"
            onClick={() => setShowCustomSize((v) => !v)}
            className={cn(
              'border px-1.5 py-0.5 font-data text-[10.5px] transition-colors cursor-pointer',
              showCustomSize ? 'border-accent bg-accent/15 text-accent' : 'border-line/50 tone-well-40 text-ink hover:border-accent/60'
            )}
          >
            {width} × {height}
          </button>
          <button
            type="button"
            title="Swap width & height"
            onClick={() => onChange(height, width)}
            className="flex h-6 w-6 items-center justify-center border border-line/50 tone-well-40 text-dim hover:border-line hover:text-ink cursor-pointer"
          >
            <ArrowLeftRight className="h-3 w-3" />
          </button>
          <Segmented value={String(activeTier)} options={TIER_OPTIONS} onChange={applyTier} />
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {ASPECT_RATIOS.map((preset) => {
          const active = activeRatioId === preset.id
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyRatio(preset)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 border py-1.5 transition-all cursor-pointer',
                active
                  ? 'border-accent bg-accent/15 text-accent shadow-[inset_0_-2px_0_var(--color-accent)]'
                  : 'border-line/45 tone-well-40 text-dim hover:border-line hover:text-ink'
              )}
            >
              <span
                style={{ width: preset.boxW, height: preset.boxH }}
                className={cn('block border transition-colors', active ? 'border-accent bg-accent/25' : 'border-dim/60')}
              />
              <span className="font-data text-[9.5px] leading-none">{preset.label}</span>
            </button>
          )
        })}
      </div>

      {showCustomSize && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-[10px] font-bold caps-5 text-faint">W</span>
            <NumberField value={width} min={64} max={4096} step={64} onChange={(v) => v !== undefined && onChange(v, height)} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-label text-[10px] font-bold caps-5 text-faint">H</span>
            <NumberField value={height} min={64} max={4096} step={64} onChange={(v) => v !== undefined && onChange(width, v)} />
          </div>
        </div>
      )}
    </div>
  )
}
