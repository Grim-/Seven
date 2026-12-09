import type { ReactNode } from 'react'
import type { StagePropFillTone, StageTextFont } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { ScrubNumber } from '../../ui'

/** Shared compact styling controls for Storyboard stage editors (props, dialogue box). Theme tones only. */

export const STYLE_LABEL_CLS = 'font-label text-[9px] caps-8 text-dim'

export const STYLE_FONTS: readonly { value: StageTextFont; label: string; cls: string }[] = [
  { value: 'serif', label: 'Serif', cls: 'font-serif' },
  { value: 'display', label: 'Display', cls: 'font-display' },
  { value: 'ui', label: 'Sans', cls: 'font-ui' },
  { value: 'mono', label: 'Mono', cls: 'font-data' }
]

export const STYLE_WEIGHTS: readonly { value: 'normal' | 'bold' | 'black'; label: string }[] = [
  { value: 'normal', label: 'Regular' },
  { value: 'bold', label: 'Bold' },
  { value: 'black', label: 'Black' }
]

const TONES: readonly { value: StagePropFillTone; label: string; swatch: string }[] = [
  { value: 'ink', label: 'Ink', swatch: 'bg-ink' },
  { value: 'accent', label: 'Accent', swatch: 'bg-accent' },
  { value: 'cyan', label: 'Cyan', swatch: 'bg-tint-cyan' },
  { value: 'amber', label: 'Amber', swatch: 'bg-tint-amber' },
  { value: 'ok', label: 'Green', swatch: 'bg-ok' },
  { value: 'alert', label: 'Red', swatch: 'bg-alert' },
  { value: 'bg', label: 'Stage Dark', swatch: 'bg-bg' }
]

export function styleChipCls(active: boolean, tone: 'accent' | 'cyan' = 'accent'): string {
  return cn(
    'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
    active
      ? tone === 'cyan'
        ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
        : 'border-accent bg-accent/15 text-accent'
      : 'border-line/45 tone-well-60 text-dim hover:text-ink'
  )
}

/** Compact theme-tone swatch picker with a "Preset" (unset) option. */
export function ToneSwatches<T extends StagePropFillTone>({
  value,
  onChange,
  allowBg = false
}: {
  value?: T
  onChange: (next: T | undefined) => void
  allowBg?: boolean
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1">
      <button type="button" title="Use the preset's color" onClick={() => onChange(undefined)} className={styleChipCls(!value)}>
        Preset
      </button>
      {TONES.filter((t) => allowBg || t.value !== 'bg').map((t) => (
        <button
          key={t.value}
          type="button"
          title={t.label}
          onClick={() => onChange(t.value as T)}
          className={cn(
            'h-6 w-6 border p-0.5 cursor-pointer',
            value === t.value ? 'border-accent ring-1 ring-accent' : 'border-line/50 hover:border-accent'
          )}
        >
          <span className={cn('block h-full w-full border border-line/40', t.swatch)} />
        </button>
      ))}
    </div>
  )
}

/** Labeled slider + numeric field cell for dense styling grids. */
export function NumCell({
  label,
  value,
  min,
  max,
  step,
  unit,
  defaultValue,
  onChange
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  defaultValue?: number
  onChange: (v: number) => void
}) {
  return (
    <ScrubNumber
      label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      unit={unit}
      defaultValue={defaultValue}
      onChange={onChange}
      className="w-full"
    />
  )
}

/** Labeled row: fixed label column + control. */
export function StyleRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className={cn(STYLE_LABEL_CLS, 'self-center')}>{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1">{children}</div>
    </>
  )
}

/** Flat titled group inside a style editor (no tabs). */
export function StyleGroup({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-t border-line/30 pt-2 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">{title}</span>
        {actions}
      </div>
      {children}
    </section>
  )
}
