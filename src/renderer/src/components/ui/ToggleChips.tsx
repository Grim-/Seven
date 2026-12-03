import { useState } from 'react'
import { cn } from '../../lib/cn'

export interface ChipOption {
  value: string
  label?: string
  hint?: string
}

/**
 * Several values picked from a row of chips, each clicked on or off. Values outside `options` (typed in
 * through `custom`) show as chips too and drop out when clicked off.
 */
export function ToggleChips({
  options,
  value,
  onChange,
  custom,
  disabled = false,
  className
}: {
  options: ChipOption[]
  value: string[]
  onChange: (next: string[]) => void
  custom?: { placeholder: string; numeric?: boolean }
  disabled?: boolean
  className?: string
}) {
  const [text, setText] = useState('')
  const known = new Set(options.map((o) => o.value))
  const shown: ChipOption[] = [...options, ...value.filter((v) => !known.has(v)).map((v) => ({ value: v }))]
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const add = () => {
    const items = text
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t && (!custom?.numeric || Number.isFinite(Number(t))))
    if (items.length) onChange([...new Set([...value, ...items])])
    setText('')
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-1', disabled && 'pointer-events-none opacity-40', className)}>
      {shown.map((o) => {
        const on = value.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            title={o.hint}
            onClick={() => toggle(o.value)}
            className={cn(
              'h-7 min-w-9 border px-2 font-data text-[12px] tabular-nums transition-colors',
              on ? 'border-accent bg-accent/15 text-ink shadow-[inset_0_-2px_0_var(--color-accent)]' : 'border-line/60 text-dim hover:border-accent/60 hover:text-ink'
            )}
          >
            {o.label ?? o.value}
          </button>
        )
      })}
      {custom && (
        <input
          value={text}
          inputMode={custom.numeric ? 'numeric' : undefined}
          placeholder={custom.placeholder}
          onChange={(e) => setText(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            } else if (e.key === 'Escape') setText('')
          }}
          className="h-7 w-16 border border-dashed border-line/60 bg-transparent px-1.5 font-data text-[12px] text-ink outline-none placeholder:text-faint focus:w-24 focus:border-accent/70"
        />
      )}
    </div>
  )
}
