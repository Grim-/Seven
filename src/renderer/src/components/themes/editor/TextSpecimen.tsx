import { useState } from 'react'
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react'
import {
  CASE_NAMES,
  TYPE_BOUNDS,
  TYPE_FONT_NAMES,
  VARIANT_NAMES,
  type FontRole,
  type LookFont,
  type LookType,
  type TypeFont,
  type TypeRole
} from '@shared/themeLook'
import { BrowsePick, HexColor, Input, Popover, ScrubNumber, Segmented, type BrowseOption } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import { cn } from '../../../lib/cn'
import { withKey, type SectionProps } from './edit'

const FAMILY_RE = /^[A-Za-z0-9 ,'"-]{0,200}$/

const TYPE_FONT_OPTIONS: BrowseOption[] = TYPE_FONT_NAMES.map((f) => ({ value: f.id, label: f.label, group: 'Fonts' }))

/**
 * Live text colour swatch: renders the label itself in its actual colour on its real background.
 * Clicking opens HexColor's popover with colour plane, hex, alpha, and reset.
 */
export function TextColorSpecimen({
  label,
  value,
  fallback,
  onChange,
  background,
  disabled = false,
  className
}: {
  label: string
  value: string | null
  fallback?: string
  onChange: (v: string | null) => void
  background?: string
  disabled?: boolean
  className?: string
}) {
  const changed = value !== null
  return (
    <div data-setting={label} data-changed={changed} className={cn('inline-flex min-w-0', className)}>
      <HexColor
        value={value}
        placeholder={fallback}
        alpha
        disabled={disabled}
        title={label}
        changed={changed}
        onReset={() => onChange(null)}
        onChange={(v) => onChange(v)}
        trigger={({ hex, changed: isChanged }) => (
          <span
            className={cn(
              'inline-flex h-8 items-center gap-1.5 border px-2.5 font-ui text-[12.5px] font-medium transition-colors',
              isChanged ? 'border-accent' : 'border-line/50 hover:border-line',
              disabled ? 'opacity-70' : 'cursor-pointer'
            )}
            style={{ color: hex, backgroundColor: background }}
          >
            {isChanged && <span className="h-1.5 w-1.5 shrink-0 bg-accent" />}
            <span className="truncate">{label}</span>
          </span>
        )}
      />
    </div>
  )
}

/**
 * Live typography role specimen (Eyebrow, Field label, Panel title, View heading).
 * Renders its own name in its actual rendered style; clicking opens a popover (or inline expandable)
 * with font family, size, weight, tracking, case, and capitals.
 */
export function TypeRoleSpecimen({
  role,
  label,
  draft,
  set,
  defaults,
  disabled = false,
  compact = false,
  mode = 'popover'
}: SectionProps & {
  role: TypeRole
  label: string
  disabled?: boolean
  compact?: boolean
  mode?: 'popover' | 'expand'
}) {
  const [expanded, setExpanded] = useState(false)
  const style = draft.type[role] ?? {}
  const base = defaults.type?.[role] ?? {}
  const changed = Boolean(draft.type[role])

  const change = (patch: Partial<LookType>) => {
    const next: LookType = { ...style, ...patch }
    for (const k of Object.keys(next) as (keyof LookType)[]) if (next[k] === undefined) delete next[k]
    set({ type: withKey(draft.type, role, Object.keys(next).length ? next : null) })
  }

  const size = style.size ?? base.size ?? TYPE_BOUNDS.size.min
  const weight = style.weight ?? base.weight ?? TYPE_BOUNDS.weight.min
  const tracking = style.tracking ?? base.tracking ?? 0

  const editor = (
    <div className={cn('flex flex-col gap-2.5 p-3', mode === 'expand' ? 'w-full' : 'w-80 max-w-[90vw]')}>
      <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-1.5">
        <span className={`type-${role} min-w-0 truncate text-ink`}>{label}</span>
        {changed && (
          <button
            type="button"
            onClick={() => set({ type: withKey(draft.type, role, null) })}
            className="inline-flex shrink-0 items-center gap-1 font-ui text-[10.5px] text-dim hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="font-ui text-[11px] text-dim">Font</span>
        <div className="w-48">
          <BrowsePick
            value={style.font ?? base.font ?? 'inherit'}
            placeholder="Inherited"
            options={TYPE_FONT_OPTIONS}
            clearable={false}
            searchable={false}
            onChange={(v) => v && change({ font: v as TypeFont })}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <ScrubNumber
          label="Sz"
          title="Font size"
          unit="px"
          value={size}
          min={TYPE_BOUNDS.size.min}
          max={TYPE_BOUNDS.size.max}
          step={0.5}
          defaultValue={base.size}
          onChange={(v) => change({ size: v === base.size ? undefined : v })}
        />
        <ScrubNumber
          label="Wt"
          title="Font weight"
          value={weight}
          min={TYPE_BOUNDS.weight.min}
          max={TYPE_BOUNDS.weight.max}
          step={100}
          defaultValue={base.weight}
          onChange={(v) => change({ weight: v === base.weight ? undefined : v })}
        />
        <ScrubNumber
          label="Trk"
          title="Letter tracking"
          unit="em"
          value={tracking}
          min={TYPE_BOUNDS.tracking.min}
          max={TYPE_BOUNDS.tracking.max}
          step={0.01}
          defaultValue={base.tracking}
          onChange={(v) => change({ tracking: v === base.tracking ? undefined : v })}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[10px] caps-12 text-dim">Case</span>
        <Segmented
          value={style.case ?? base.case ?? 'none'}
          options={CASE_NAMES.map((c) => ({ value: c.id, label: c.label }))}
          onChange={(v) => change({ case: v === base.case ? undefined : v })}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[10px] caps-12 text-dim">Capitals</span>
        <Segmented
          value={style.variant ?? base.variant ?? 'normal'}
          options={VARIANT_NAMES.map((c) => ({ value: c.id, label: c.label }))}
          onChange={(v) => change({ variant: v === base.variant ? undefined : v })}
        />
      </div>
    </div>
  )

  const row = (
    <div
      data-setting={label}
      data-changed={changed}
      className={cn(
        'flex items-center justify-between gap-2 border transition-colors',
        compact ? 'inline-flex h-8 max-w-full px-2.5' : 'w-full min-w-0 px-2.5 py-1.5',
        changed ? 'border-accent/80 tone-well-60' : 'border-line/40 tone-panel-40 hover:border-line',
        disabled ? 'opacity-60' : 'cursor-pointer'
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {mode === 'expand' && (expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-dim" />)}
        {changed && <span className="h-1.5 w-1.5 shrink-0 bg-accent" />}
        <span className={cn(`type-${role} truncate text-ink`, compact && '!text-[12.5px] !leading-none')}>{label}</span>
      </span>
      <span className="shrink-0 font-data text-[10px] text-faint">
        {size}px · {weight}
      </span>
    </div>
  )

  if (mode === 'expand') {
    return (
      <div className="flex min-w-0 flex-col">
        <button type="button" disabled={disabled} onClick={() => setExpanded((v) => !v)} className="w-full text-left">
          {row}
        </button>
        {expanded && !disabled && <div className="border-x border-b border-line/40 tone-panel-50">{editor}</div>}
      </div>
    )
  }

  if (disabled) return row

  return (
    <Popover
      title={label}
      align="start"
      rootClassName={compact ? undefined : 'w-full'}
      triggerClassName={compact ? undefined : 'w-full'}
      trigger={row}
    >
      {() => editor}
    </Popover>
  )
}

/**
 * Live font-family specimen (Controls, Labels, Headings, Reading, Numbers).
 * Shows the role label rendered in its own font family; clicking opens a popover
 * with the CSS family stack input and compact font-file PictureField.
 */
export function FontRoleSpecimen({
  role,
  label,
  draft,
  set,
  defaults,
  disabled = false
}: SectionProps & {
  role: FontRole
  label: string
  disabled?: boolean
}) {
  const font = draft.fonts[role]
  const changed = font !== undefined
  const change = (next: LookFont | null) => set({ fonts: withKey(draft.fonts, role, next) })
  const previewFamily = (font?.family ?? defaults.fonts?.[role]?.family ?? 'inherit').split(',')[0]?.replace(/['"]/g, '').trim()

  const trigger = (
    <div
      data-setting={`Font ${label}`}
      data-changed={changed}
      className={cn(
        'flex w-full min-w-0 items-center justify-between gap-2 border px-2.5 py-1.5 transition-colors',
        changed ? 'border-accent/80 tone-well-60' : 'border-line/40 tone-panel-40 hover:border-line',
        disabled ? 'opacity-60' : 'cursor-pointer'
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {changed && <span className="h-1.5 w-1.5 shrink-0 bg-accent" />}
        <span className={`font-${role} truncate text-[12.5px] text-ink`}>{label}</span>
      </span>
      <span className="max-w-[9rem] truncate font-data text-[10px] text-faint">{previewFamily}</span>
    </div>
  )

  if (disabled) return trigger

  return (
    <Popover title={`${label} font`} align="start" rootClassName="w-full" triggerClassName="w-full" trigger={trigger}>
      {() => (
        <div className="flex w-72 flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-1.5">
            <span className={`font-${role} truncate text-[13px] text-ink`}>{label} · Aa 0123</span>
            {changed && (
              <button
                type="button"
                onClick={() => change(null)}
                className="inline-flex shrink-0 items-center gap-1 font-ui text-[10.5px] text-dim hover:text-accent cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-ui text-[10.5px] text-dim">Font family stack</span>
            <Input
              value={font?.family ?? ''}
              placeholder={defaults.fonts?.[role]?.family}
              spellCheck={false}
              onChange={(e) => FAMILY_RE.test(e.target.value) && change(e.target.value.trim() ? { family: e.target.value, file: font?.file ?? null } : null)}
              className="h-7 font-mono text-[11px]"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-ui text-[10.5px] text-dim">Font file</span>
            <PictureField
              compact
              label="Font file"
              value={font?.file ?? null}
              options={{ kinds: ['file'], what: 'a font file' }}
              onChange={(file) => change({ family: font?.family || defaults.fonts?.[role]?.family || 'sans-serif', file })}
            />
          </div>
        </div>
      )}
    </Popover>
  )
}
