import { RotateCcw } from 'lucide-react'
import type { SurfaceStyle } from '@shared/themeLook'
import { readProps, writeProps } from '../../../lib/skins/surfaceCss'
import { HexColor, ScrubNumber, Toggle } from '../../ui'

const PROPS = ['border-width', 'border-color', 'border-radius', 'font-size', 'background-color', 'box-shadow'] as const

function parsePx(raw: string): number | null {
  if (!raw) return null
  const n = parseFloat(raw)
  return Number.isFinite(n) ? n : null
}

/**
 * Per-surface direct overrides for border width, corner radius, font size, border/background colour,
 * and shadow/glow toggle. Lets users hide/recolour an element's border or focus glow and resize text
 * directly without writing raw CSS or changing global tokens.
 */
export function SurfaceStyleControls({
  style,
  fallbackLine,
  fallbackBg,
  onChange,
  disabled = false
}: {
  style: SurfaceStyle
  fallbackLine?: string
  fallbackBg?: string
  onChange: (next: SurfaceStyle) => void
  disabled?: boolean
}) {
  const now = readProps(style, '', PROPS)
  const borderWidth = parsePx(now['border-width'])
  const borderRadius = parsePx(now['border-radius'])
  const fontSize = parsePx(now['font-size'])
  const borderColor = now['border-color'] || null
  const bgColor = now['background-color'] || null
  const shadowHidden = now['box-shadow']?.trim() === 'none'

  const patch = (next: Record<string, string | null>) => {
    if (disabled) return
    onChange(writeProps(style, '', next))
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="flex items-center gap-0.5">
          <div className="min-w-0 flex-1">
            <ScrubNumber
              label="Border"
              title="Border width on this element (0px hides the border)"
              unit="px"
              value={borderWidth ?? 1}
              min={0}
              max={12}
              step={1}
              onChange={(n) => patch({ 'border-width': `${Math.max(0, n)}px` })}
            />
          </div>
          {borderWidth !== null && !disabled && (
            <button
              type="button"
              title="Reset border width to default"
              onClick={() => patch({ 'border-width': null })}
              className="flex h-7 w-5 shrink-0 items-center justify-center border border-line/40 text-faint hover:border-line hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <div className="min-w-0 flex-1">
            <ScrubNumber
              label="Radius"
              title="Corner radius override on this element"
              unit="px"
              value={borderRadius ?? 0}
              min={0}
              max={32}
              step={1}
              onChange={(n) => patch({ 'border-radius': `${Math.max(0, n)}px` })}
            />
          </div>
          {borderRadius !== null && !disabled && (
            <button
              type="button"
              title="Reset corner radius to default"
              onClick={() => patch({ 'border-radius': null })}
              className="flex h-7 w-5 shrink-0 items-center justify-center border border-line/40 text-faint hover:border-line hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <div className="min-w-0 flex-1">
            <ScrubNumber
              label="Text"
              title="Font size override on this element"
              unit="px"
              value={fontSize ?? 14}
              min={9}
              max={36}
              step={0.5}
              onChange={(n) => patch({ 'font-size': `${Math.max(8, n)}px` })}
            />
          </div>
          {fontSize !== null && !disabled && (
            <button
              type="button"
              title="Reset font size to default"
              onClick={() => patch({ 'font-size': null })}
              className="flex h-7 w-5 shrink-0 items-center justify-center border border-line/40 text-faint hover:border-line hover:text-accent cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <HexColor
            compact
            alpha
            disabled={disabled}
            title="Border colour (this element only)"
            value={borderColor}
            placeholder={fallbackLine}
            changed={borderColor !== null}
            onReset={() => patch({ 'border-color': null })}
            onChange={(v) => patch({ 'border-color': v })}
            trigger={({ hex, changed }) => (
              <span className={`inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] text-ink ${changed ? 'border-accent' : 'border-line/45 hover:border-line'} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
                <span className="h-3 w-3 shrink-0 border border-line/60" style={{ backgroundColor: hex }} />
                <span>Border</span>
              </span>
            )}
          />
          <HexColor
            compact
            alpha
            disabled={disabled}
            title="Background colour (this element only)"
            value={bgColor}
            placeholder={fallbackBg}
            changed={bgColor !== null}
            onReset={() => patch({ 'background-color': null })}
            onChange={(v) => patch({ 'background-color': v })}
            trigger={({ hex, changed }) => (
              <span className={`inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] text-ink ${changed ? 'border-accent' : 'border-line/45 hover:border-line'} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
                <span className="h-3 w-3 shrink-0 border border-line/60" style={{ backgroundColor: hex }} />
                <span>Fill</span>
              </span>
            )}
          />
        </div>

        <label className="inline-flex items-center gap-1.5 font-ui text-[11px] text-dim" title="Turn off to hide inset shadow and focus glow on this element">
          <span>Shadow</span>
          <Toggle checked={!shadowHidden} disabled={disabled} onChange={(on) => patch({ 'box-shadow': on ? null : 'none' })} />
        </label>
      </div>
    </div>
  )
}
