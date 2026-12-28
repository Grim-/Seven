import { RotateCcw } from 'lucide-react'
import { HexColor, Popover } from '../../ui'
import { cn } from '../../../lib/cn'

export function SwatchChip({
  label,
  value,
  fallback,
  onChange,
  alpha = true,
  disabled = false,
  badge,
  className
}: {
  label: string
  value: string | null
  fallback?: string
  onChange: (v: string | null) => void
  alpha?: boolean
  disabled?: boolean
  badge?: string
  className?: string
}) {
  const changed = value !== null
  return (
    <div data-setting={label} data-changed={changed} className={cn('inline-flex min-w-0', className)}>
      <HexColor
        value={value}
        placeholder={fallback}
        alpha={alpha}
        disabled={disabled}
        title={label}
        changed={changed}
        onReset={() => onChange(null)}
        onChange={(v) => onChange(v)}
        trigger={({ hex, changed: isChanged }) => (
          <span
            className={cn(
              'inline-flex h-7 items-center gap-1.5 border px-1.5 pr-2 transition-colors',
              isChanged ? 'border-accent/80 tone-well-70 text-ink' : 'border-line/50 tone-panel-50 text-ink/90 hover:border-line',
              disabled ? 'opacity-60' : 'cursor-pointer'
            )}
          >
            <span className="h-3.5 w-3.5 shrink-0 border border-line/60" style={{ background: hex }} />
            <span className="truncate font-ui text-[11px]">{label}</span>
            {badge && <span className="font-label text-[9px] caps text-faint">{badge}</span>}
          </span>
        )}
      />
    </div>
  )
}

export function TintPairChip({
  label,
  fillValue,
  fillFallback,
  inkValue,
  inkFallback,
  onFillChange,
  onInkChange,
  disabled = false
}: {
  label: string
  fillValue: string | null
  fillFallback?: string
  inkValue?: string | null
  inkFallback?: string
  onFillChange: (v: string | null) => void
  onInkChange?: (v: string | null) => void
  disabled?: boolean
}) {
  const fill = fillValue ?? fillFallback ?? ''
  const ink = inkValue ?? inkFallback ?? fill
  const changed = fillValue !== null || (inkValue !== undefined && inkValue !== null)

  const chip = (
    <span
      data-setting={label}
      data-changed={changed}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] transition-colors',
        changed ? 'border-accent' : 'border-line/50 hover:border-line',
        disabled ? 'opacity-60' : 'cursor-pointer'
      )}
      style={{
        backgroundColor: fill ? `color-mix(in srgb, ${fill} 18%, transparent)` : undefined,
        color: ink || undefined
      }}
    >
      <span className="h-2.5 w-2.5 shrink-0 border border-line/60" style={{ background: fill || undefined }} />
      <span className="truncate font-medium">{label}</span>
    </span>
  )

  if (disabled) return chip

  return (
    <Popover title={`${label} tint`} align="start" trigger={chip}>
      {() => (
        <div className="flex w-72 flex-col gap-2.5 p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-1.5">
            <span className="font-label text-[10px] font-semibold caps-12 text-dim">{label} tint</span>
            {changed && (
              <button
                type="button"
                onClick={() => {
                  onFillChange(null)
                  onInkChange?.(null)
                }}
                className="inline-flex items-center gap-1 font-ui text-[10.5px] text-dim hover:text-accent cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-ui text-[10.5px] text-dim">Fill / accent</span>
            <HexColor value={fillValue} placeholder={fillFallback} alpha onChange={onFillChange} />
          </div>
          {onInkChange && (
            <div className="flex flex-col gap-1">
              <span className="font-ui text-[10.5px] text-dim">Text on tint</span>
              <HexColor value={inkValue ?? null} placeholder={inkFallback} alpha onChange={onInkChange} />
            </div>
          )}
        </div>
      )}
    </Popover>
  )
}
