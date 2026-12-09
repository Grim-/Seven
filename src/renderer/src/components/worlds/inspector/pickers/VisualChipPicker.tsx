import { useMemo, useRef, useState } from 'react'
import { ChevronDown, Flag, Plus, Search, X } from 'lucide-react'
import { cn } from '../../../../lib/cn'
import type { BrowseOption } from '../../../ui'
import { FloatLayer } from '../../../ui/FloatLayer'
import { useStoryVarEntries } from '../../storyboardEditor/storyVarContext'

/**
 * Compact wrapped pill-chip picker for short enumerated game definitions
 * (Skills/Checks, Stats/Resources, Damage Types, ECS Components).
 */
export function VisualChipPicker({
  value,
  onChange,
  options,
  placeholder = 'None',
  allowCustom = false,
  clearable = true
}: {
  value: string | null | undefined
  onChange: (next: string) => void
  options: readonly BrowseOption[]
  placeholder?: string
  allowCustom?: boolean
  clearable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const cur = (value ?? '').trim()
  const active = options.find((o) => o.value === cur)
  const inlineDirect = options.length <= 10 && !allowCustom

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.group ?? '').toLowerCase().includes(q)
    )
  }, [options, query])

  if (inlineDirect) {
    return (
      <div className="flex flex-wrap gap-1">
        {clearable && (
          <button
            type="button"
            onClick={() => onChange('')}
            className={cn(
              'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
              !cur ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {placeholder}
          </button>
        )}
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
              cur === o.value
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    )
  }

  const trimmed = query.trim()
  const exact = options.some((o) => o.value.toLowerCase() === trimmed.toLowerCase())

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 border border-line/55 tone-panel-75 px-2 py-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className={cn('truncate font-ui text-[11px] font-semibold', cur ? 'text-ink' : 'text-faint')}>
            {active?.label ?? (cur || placeholder)}
          </span>
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-dim transition-transform', open && 'rotate-180 text-accent')} />
        </button>
        {clearable && cur && (
          <button
            type="button"
            title="Clear"
            onClick={() => onChange('')}
            className="text-dim hover:text-alert cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-1.5 border border-accent/40 tone-well-70 p-2">
          <div className="flex items-center gap-1.5 border border-line/50 tone-panel-80 px-2 py-1">
            <Search className="h-3 w-3 shrink-0 text-dim" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && allowCustom && trimmed && !exact) {
                  onChange(trimmed)
                  setQuery('')
                  setOpen(false)
                }
              }}
              placeholder={allowCustom ? 'Filter or type custom key…' : 'Filter…'}
              className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
            />
          </div>
          {allowCustom && trimmed && !exact && (
            <button
              type="button"
              onClick={() => {
                onChange(trimmed)
                setQuery('')
                setOpen(false)
              }}
              className="inline-flex items-center gap-1 self-start border border-tint-cyan/50 bg-tint-cyan/12 px-2 py-0.5 font-data text-[10px] font-semibold text-tint-cyan hover:bg-tint-cyan/20 cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Use &ldquo;{trimmed}&rdquo;
            </button>
          )}
          <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto pr-0.5">
            {filtered.map((o) => (
              <button
                key={o.value}
                type="button"
                title={o.group ? `${o.group} · ${o.value}` : o.value}
                onClick={() => {
                  onChange(o.value)
                  setOpen(false)
                }}
                className={cn(
                  'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                  cur === o.value
                    ? 'border-accent bg-accent/18 text-accent'
                    : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Variable / Flag Key picker combining live graph variables, board inputs, world flags,
 * and instant custom key entry in a chip-strip + inline input (replaces `<BrowsePick options={opts.flags} />`).
 */
export function VarKeyPicker({
  value,
  onChange,
  options = [],
  placeholder = 'variable_key'
}: {
  value: string | null | undefined
  onChange: (next: string) => void
  options?: readonly BrowseOption[]
  placeholder?: string
}) {
  const varEntries = useStoryVarEntries()
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const cur = (value ?? '').trim()

  const merged = useMemo(() => {
    const seen = new Set<string>()
    const out: { key: string; label: string; source: string }[] = []
    for (const v of varEntries) {
      if (v.source === 'Actor') continue
      if (seen.has(v.key)) continue
      seen.add(v.key)
      out.push({ key: v.key, label: v.label, source: v.source })
    }
    for (const o of options) {
      if (!o.value.trim() || seen.has(o.value)) continue
      seen.add(o.value)
      out.push({ key: o.value, label: o.label, source: o.group || 'Flag' })
    }
    return out
  }, [varEntries, options])

  return (
    <div className="flex flex-col">
      <div ref={anchor} className="flex items-center gap-1 border border-line/55 tone-well-70 px-2">
        <Flag className="h-3 w-3 shrink-0 text-tint-cyan" />
        <input
          type="text"
          value={cur}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="h-7 w-full bg-transparent font-data text-[11px] text-ink placeholder:text-faint focus:outline-none"
        />
        {cur && (
          <button type="button" title="Clear key" onClick={() => onChange('')} className="text-dim hover:text-alert cursor-pointer">
            <X className="h-3 w-3" />
          </button>
        )}
        {merged.length > 0 && (
          <button
            type="button"
            title="Show available variables & flags"
            onClick={() => setOpen((v) => !v)}
            className="text-dim hover:text-accent cursor-pointer"
          >
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180 text-accent')} />
          </button>
        )}
      </div>

      {/* Floats over the UI instead of pushing everything below it down */}
      {open && merged.length > 0 && (
        <FloatLayer
          anchor={anchor}
          onClose={() => setOpen(false)}
          align="start"
          className="w-64 max-h-48 flex-row flex-wrap content-start gap-1 border-tint-cyan/35 p-1.5"
        >
          {merged
            .filter((m) => !cur || m.key.toLowerCase().includes(cur.toLowerCase()) || m.label.toLowerCase().includes(cur.toLowerCase()))
            .slice(0, 24)
            .map((m) => (
              <button
                key={m.key}
                type="button"
                title={`${m.source} · ${m.label}`}
                onClick={() => {
                  onChange(m.key)
                  setOpen(false)
                }}
                className={cn(
                  'border px-1.5 py-0.5 font-data text-[10px] font-semibold cursor-pointer',
                  cur === m.key
                    ? 'border-tint-cyan bg-tint-cyan/18 text-tint-cyan'
                    : 'border-line/45 tone-well-60 text-dim hover:border-tint-cyan hover:text-ink'
                )}
              >
                {m.key}
              </button>
            ))}
        </FloatLayer>
      )}
    </div>
  )
}
