import { useMemo } from 'react'
import type { VfxColorStop, VfxColorToken, VfxColorValue } from '@shared/vfx'
import { cn } from '../../lib/cn'
import { readVfxThemePalette, vfxColorToHex } from '../../vfx/themePalette'
import { HexColor, NumberField } from '../ui'

const THEME_SWATCHES: readonly { id: VfxColorToken; label: string; dot: string }[] = [
  { id: 'accent', label: 'Accent', dot: 'bg-accent' },
  { id: 'cyan', label: 'Cyan', dot: 'bg-tint-cyan' },
  { id: 'alert', label: 'Alert', dot: 'bg-alert' },
  { id: 'ok', label: 'Ok', dot: 'bg-ok' },
  { id: 'amber', label: 'Amber', dot: 'bg-tint-amber' },
  { id: 'purple', label: 'Purple', dot: 'bg-tint-purple' },
  { id: 'ink', label: 'Ink', dot: 'bg-ink' }
]

/**
 * Free-choice color picker reusing Seven's native `HexColor` (full color wheel + hex input)
 * paired with compact 1-click theme-reactive semantic swatches.
 */
export function VfxColorField({
  label,
  value,
  onChange,
  compact = false
}: {
  label?: string
  value: VfxColorValue | undefined
  onChange: (next: VfxColorValue) => void
  compact?: boolean
}) {
  const palette = useMemo(() => readVfxThemePalette(), [])
  const hexValue = vfxColorToHex(value, palette)

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <div className="flex items-center justify-between gap-1">
          <span className="font-label text-[9px] caps-8 text-dim">{label}</span>
          {value && !value.startsWith('#') && (
            <span className="font-data text-[9px] uppercase text-accent">theme:{value}</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <HexColor
          value={hexValue}
          onChange={(hex) => onChange(hex as VfxColorValue)}
        />
        {!compact && (
          <div className="flex items-center gap-1 border-l border-line/40 pl-1.5" title="Quick theme-reactive tokens">
            {THEME_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={`Theme token: ${sw.label}`}
                onClick={() => onChange(sw.id)}
                className={cn(
                  'h-5 w-5 border transition-transform hover:scale-110 cursor-pointer',
                  sw.dot,
                  value === sw.id ? 'border-ink ring-1 ring-accent' : 'border-line/60'
                )}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Compact 3-stop Color-over-Lifetime editor (Start → Mid → End) with a live gradient preview bar
 * and native `HexColor` pickers + alpha % fields packed tightly into a 3-column grid.
 */
export function VfxColorStopsEditor({
  fallbackColor,
  stops,
  onChange
}: {
  fallbackColor: VfxColorValue
  stops: readonly VfxColorStop[] | undefined
  onChange: (next: VfxColorStop[]) => void
}) {
  const palette = useMemo(() => readVfxThemePalette(), [])
  const normalized: [VfxColorStop, VfxColorStop, VfxColorStop] = useMemo(() => {
    if (stops && stops.length >= 3) {
      return [stops[0], stops[Math.floor(stops.length / 2)], stops[stops.length - 1]]
    }
    if (stops && stops.length === 2) {
      return [stops[0], { t: 0.45, color: stops[0].color, alpha: 0.8 }, stops[1]]
    }
    return [
      { t: 0, color: 'ink', alpha: 0.95 },
      { t: 0.4, color: fallbackColor, alpha: 0.85 },
      { t: 1, color: fallbackColor, alpha: 0 }
    ]
  }, [stops, fallbackColor])

  const gradientCss = useMemo(() => {
    const parts = normalized.map((st) => {
      const hex = vfxColorToHex(st.color, palette)
      const pct = Math.round(st.t * 100)
      return `color-mix(in srgb, ${hex} ${Math.round(st.alpha * 100)}%, transparent) ${pct}%`
    })
    return `linear-gradient(90deg, ${parts.join(', ')})`
  }, [normalized, palette])

  const updateStop = (idx: 0 | 1 | 2, patch: Partial<VfxColorStop>) => {
    const copy: VfxColorStop[] = normalized.map((s, i) => (i === idx ? { ...s, ...patch } : { ...s }))
    onChange(copy)
  }

  const labels = ['Birth (0%)', 'Mid (45%)', 'Death (100%)'] as const

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-label text-[9px] caps-8 text-dim">Color & Alpha Over Lifetime</span>
      </div>
      <div className="h-4 w-full border border-line/60 bg-well" style={{ backgroundImage: gradientCss }} />
      <div className="grid grid-cols-3 gap-1.5">
        {([0, 1, 2] as const).map((idx) => {
          const st = normalized[idx]
          const hex = vfxColorToHex(st.color, palette)
          return (
            <div key={idx} className="flex flex-col gap-1 border border-line/45 tone-well-50 p-1.5">
              <span className="font-label text-[8.5px] caps-8 text-dim">{labels[idx]}</span>
              <div className="flex items-center gap-1">
                <label
                  title="Pick any color"
                  className="relative h-6 w-6 shrink-0 cursor-pointer border border-line"
                  style={{ background: hex }}
                >
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => updateStop(idx, { color: e.target.value as VfxColorValue })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <NumberField
                    value={Math.round(st.alpha * 100)}
                    min={0}
                    max={100}
                    step={5}
                    onChange={(pct) => updateStop(idx, { alpha: Math.max(0, Math.min(100, pct ?? 0)) / 100 })}
                    className="h-6 w-full px-1.5 text-[10.5px]"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
