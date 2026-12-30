import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { listKeys } from '../../lib/listKeys'
import { useKeepInView } from '../../lib/useKeepInView'
import { Popover } from './Popover'
import { VirtualList, type VirtualListHandle } from './VirtualList'

export interface BrowseOption {
  value: string
  label: string
  group: string
  note?: string
  leading?: ReactNode
}

type BrowseRow =
  | { kind: 'group'; key: string; label: string }
  | { kind: 'option'; key: string; option: BrowseOption; optionIndex: number }

const BrowseOptionRow = memo(function BrowseOptionRow({
  option,
  selected,
  highlighted,
  hasClear,
  onSelect
}: {
  option: BrowseOption
  selected: boolean
  highlighted: boolean
  hasClear: boolean
  onSelect: (opt: BrowseOption) => void
}) {
  return (
    <button
      type="button"
      data-on={selected ? 'true' : undefined}
      onClick={() => onSelect(option)}
      className={cn(
        'flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-secondary-ink/[0.08] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
        highlighted && 'bg-accent/15',
        selected && 'border-l-2 border-l-secondary-ink'
      )}
    >
      {option.leading && <span className="shrink-0">{option.leading}</span>}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13px] text-ink">{option.label}</span>
          {selected && hasClear && (
            <span className="shrink-0 font-label text-[10px] caps-12 text-secondary-ink">Unselect</span>
          )}
        </div>
        {option.note && <span className="truncate text-[11.5px] text-dim">{option.note}</span>}
      </div>
    </button>
  )
})

export function BrowseList({
  options,
  value,
  onPick,
  onClear,
  clearLabel = 'None',
  allowCustom = false,
  searchable = true,
  placeholder = 'Filter'
}: {
  options: BrowseOption[]
  value: string | null
  onPick: (value: string) => void
  onClear?: () => void
  clearLabel?: string
  allowCustom?: boolean
  searchable?: boolean
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<VirtualListHandle>(null)
  const trimmed = query.trim()
  const q = trimmed.toLowerCase()

  const { ordered, rows, optionRowIndex } = useMemo(() => {
    const shown = options.filter((o) => !q || `${o.value} ${o.label} ${o.group} ${o.note ?? ''}`.toLowerCase().includes(q))
    const byGroup = new Map<string, BrowseOption[]>()
    for (const o of shown) {
      let bucket = byGroup.get(o.group)
      if (!bucket) {
        bucket = []
        byGroup.set(o.group, bucket)
      }
      bucket.push(o)
    }
    const flatOptions: BrowseOption[] = []
    const flatRows: BrowseRow[] = []
    const optToRow: number[] = []
    for (const [group, items] of byGroup) {
      flatRows.push({ kind: 'group', key: `g:${group}`, label: group })
      for (const o of items) {
        const optionIndex = flatOptions.length
        flatOptions.push(o)
        optToRow.push(flatRows.length)
        flatRows.push({ kind: 'option', key: `o:${group}:${o.value}`, option: o, optionIndex })
      }
    }
    return { ordered: flatOptions, rows: flatRows, optionRowIndex: optToRow }
  }, [options, q])

  const showClear = Boolean(onClear && (!q || `${clearLabel} none clear reset all`.toLowerCase().includes(q)))
  const exactMatch = Boolean(trimmed && options.some((o) => o.value.toLowerCase() === q || o.label.toLowerCase() === q))
  const canUseCustom = allowCustom && Boolean(trimmed) && !exactMatch

  const selectOption = useCallback(
    (opt: BrowseOption) => {
      if (onClear && opt.value === value) onClear()
      else onPick(opt.value)
    },
    [onClear, onPick, value]
  )

  const activeRowIndex = ordered[at] ? (optionRowIndex[at] ?? -1) : -1
  useKeepInView(activeRowIndex, listRef)

  const activeOption = ordered[at] ?? null
  const handleListKeys = listKeys(
    ordered,
    activeOption,
    (next) => {
      const idx = ordered.indexOf(next)
      if (idx >= 0) setAt(idx)
    },
    (picked) => selectOption(picked)
  )

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !activeOption && canUseCustom) {
      e.preventDefault()
      onPick(trimmed)
      return
    }
    handleListKeys(e)
  }

  const keepMounted = useMemo(() => (activeRowIndex >= 0 ? [activeRowIndex] : undefined), [activeRowIndex])
  const highlightedValue = activeOption?.value

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {searchable && (
        <input
          autoFocus
          value={query}
          placeholder={placeholder}
          onChange={(e) => {
            setQuery(e.target.value)
            setAt(0)
          }}
          onKeyDown={keys}
          className="h-8 border border-line/60 tone-well-40 px-2.5 text-[13px] text-ink outline-none placeholder:text-faint focus:border-accent/70"
        />
      )}
      <div ref={scrollerRef} className="max-h-[60vh] min-h-0 overflow-y-auto">
        {showClear && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="mb-1 flex w-full items-center justify-between border-b border-line/50 px-2.5 py-1.5 text-left text-[12.5px] text-dim hover:bg-secondary-ink/[0.08] hover:text-ink"
          >
            <span className="truncate">{clearLabel}</span>
            <span className="shrink-0 font-label text-[10px] caps-12 text-faint">Clear</span>
          </button>
        )}
        {canUseCustom && (
          <button
            type="button"
            onClick={() => onPick(trimmed)}
            className="mb-1 flex w-full items-center justify-between border border-dashed border-accent/50 bg-accent/10 px-2.5 py-1.5 text-left font-ui text-[12px] text-accent hover:bg-accent/20"
          >
            <span>Use custom &ldquo;{trimmed}&rdquo;</span>
          </button>
        )}
        {rows.length > 0 && (
          <VirtualList
            ref={listRef}
            count={rows.length}
            scroller={scrollerRef}
            estimate={36}
            overscan={10}
            keyOf={(i) => rows[i].key}
            keepMounted={keepMounted}
          >
            {(i) => {
              const row = rows[i]
              if (row.kind === 'group') {
                return (
                  <span className="block tone-panel-95 py-1 font-label text-[9.5px] font-bold caps-16 text-accent-soft">
                    {row.label}
                  </span>
                )
              }
              return (
                <BrowseOptionRow
                  option={row.option}
                  selected={row.option.value === value}
                  highlighted={highlightedValue === row.option.value}
                  hasClear={Boolean(onClear)}
                  onSelect={selectOption}
                />
              )
            }}
          </VirtualList>
        )}
        {!ordered.length && !canUseCustom && !showClear && <span className="block px-2.5 py-2 text-[12.5px] text-dim">Nothing matches.</span>}
      </div>
    </div>
  )
}

export function BrowsePick({
  value,
  options,
  placeholder,
  onChange,
  allowCustom = false,
  clearable = true,
  searchable = true,
  showGroup = false,
  disabled = false,
  align = 'start',
  className,
  triggerClassName,
  popoverClassName
}: {
  value: string | null
  options: BrowseOption[]
  placeholder: string
  onChange: (value: string | null) => void
  allowCustom?: boolean
  clearable?: boolean
  searchable?: boolean
  showGroup?: boolean
  disabled?: boolean
  align?: 'start' | 'end'
  className?: string
  triggerClassName?: string
  popoverClassName?: string
}) {
  const chosen = options.find((o) => o.value === value)
  const displayLabel = chosen?.label ?? (allowCustom && value ? value : placeholder)
  const hasValue = Boolean(chosen || (allowCustom && value))
  return (
    <div className={cn('flex min-w-0 items-stretch', className)}>
      <Popover
        align={align}
        disabled={disabled}
        triggerSurface="field"
        className={cn('w-[min(30rem,92vw)] p-3', popoverClassName)}
        rootClassName="min-w-0 flex-1"
        triggerClassName={cn(
          'flex h-full min-h-7 w-full min-w-0 items-center gap-2 border border-line/60 tone-well-40 px-2 text-left text-[12.5px]',
          disabled ? 'opacity-50 cursor-default' : 'hover:border-accent/70 cursor-pointer',
          triggerClassName
        )}
        trigger={
          <>
            {chosen?.leading && <span className="shrink-0">{chosen.leading}</span>}
            <span title={displayLabel} className={cn('min-w-0 flex-1 truncate', hasValue ? 'text-ink' : 'text-faint')}>{displayLabel}</span>
            {showGroup && chosen ? (
              <span className="shrink-0 font-label text-[10px] caps-12 text-dim">{chosen.group}</span>
            ) : (
              !chosen && allowCustom && value && <span className="shrink-0 font-label text-[10px] caps-12 text-accent">Custom</span>
            )}
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" />
          </>
        }
      >
        {(close) => (
          <BrowseList
            options={options}
            value={value}
            allowCustom={allowCustom}
            searchable={searchable}
            placeholder={allowCustom ? 'Filter or type custom…' : 'Filter'}
            clearLabel={placeholder}
            onClear={
              clearable && hasValue
                ? () => {
                    onChange(null)
                    close()
                  }
                : undefined
            }
            onPick={(next) => {
              onChange(next)
              close()
            }}
          />
        )}
      </Popover>
      {hasValue && clearable && (
        <button type="button" title="Clear" onClick={() => onChange(null)} className="ml-1 shrink-0 px-1 text-faint hover:text-ink cursor-pointer">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
