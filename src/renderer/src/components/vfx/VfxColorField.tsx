import { useMemo } from 'react'
import type { VfxColorStop, VfxColorToken, VfxColorValue } from '@shared/vfx'
import { cn } from '../../lib/cn'
import { readVfxThemePalette, vfxColorToHex } from '../../vfx/themePalette'
import { GradientField, HexColor, type GradientPalette, type GradientStopCodec } from '../ui'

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
  compact = false,
  inline = false
}: {
  label?: string
  value: VfxColorValue | undefined
  onChange: (next: VfxColorValue) => void
  compact?: boolean
  /** The picker shown open (`HexColor` `inline`), for a popover that is already the picker. */
  inline?: boolean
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
      <div className={cn('flex gap-1.5', inline ? 'flex-col' : 'flex-wrap items-center')}>
        <HexColor
          inline={inline}
          value={hexValue}
          onChange={(hex) => onChange(hex as VfxColorValue)}
        />
        {!compact && (
          <div className={cn('flex items-center gap-1', !inline && 'border-l border-line/40 pl-1.5')} title="Quick theme-reactive tokens">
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

/** VFX colour stops in a `GradientField`: `t` 0–1 shown as 0–100%, a hex or theme colour, an opacity. */
export const VFX_COLOR_STOPS: GradientStopCodec<VfxColorStop> = {
  at: (s) => s.t * 100,
  colour: (s) => s.color,
  alpha: (s) => s.alpha,
  write: (s, p) => ({
    t: p.at !== undefined ? p.at / 100 : (s?.t ?? 0),
    color: (p.colour ?? s?.color ?? 'ink') as VfxColorValue,
    alpha: p.alpha ?? s?.alpha ?? 1
  })
}

/** The theme colours a VFX colour can follow, each shown as the theme has it now. */
export function useVfxGradientPalette(): GradientPalette {
  const palette = useMemo(() => readVfxThemePalette(), [])
  return useMemo(() => ({ colours: THEME_SWATCHES, hexOf: (colour: string) => vfxColorToHex(colour as VfxColorValue, palette) }), [palette])
}

/** Colour and opacity over a lifetime: any number of stops, each a hex or a theme colour. */
export function VfxColorStopsField({
  fallbackColor,
  stops,
  onChange
}: {
  fallbackColor: VfxColorValue
  stops: readonly VfxColorStop[] | undefined
  onChange: (next: VfxColorStop[]) => void
}) {
  const palette = useVfxGradientPalette()
  return (
    <div className="flex flex-col gap-1">
      <span className="font-label text-[9px] caps-8 text-dim">Color & Alpha Over Lifetime</span>
      <GradientField stops={[...(stops ?? [])]} codec={VFX_COLOR_STOPS} palette={palette} newColour={palette.hexOf(fallbackColor)} onChange={onChange} />
    </div>
  )
}
