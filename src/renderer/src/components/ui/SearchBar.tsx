import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Filter, Search as SearchIcon, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { skinSurface } from '../skins/skinSurface'

export interface SearchBarScope {
  /** Short label shown inside the inline scope pill (e.g. 'Global', 'Folder', 'Characters'). */
  label: string
  /** True when narrowed to a local/contextual scope (highlights pill & uses Filter icon). */
  active: boolean
  title?: string
  onToggle: () => void
}

export interface SearchBarInputRenderProps {
  ref: RefObject<HTMLInputElement | null>
  value: string
  onChange: (next: string) => void
  onFocus: () => void
  onBlur: () => void
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  placeholder: string
  className: string
}

export interface SearchBarProps {
  value: string
  onChange: (next: string) => void
  /** Called on clear button or Escape-with-value (defaults to `onChange('')`). */
  onClear?: () => void
  /** Called when Escape is pressed on an already-empty bar. */
  onEscapeEmpty?: () => void
  /** Optional extra keydown handler run before default Tab/Escape handling. */
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
  onFocus?: () => void
  onBlur?: () => void
  placeholder?: string
  title?: string
  /** Highlights the bar as active/open (e.g. when a dropdown is open). */
  active?: boolean
  /** Optional inline scope toggle pill (also toggled with Tab). */
  scope?: SearchBarScope
  /** Optional live match count readout shown while filtering. */
  count?: number
  total?: number
  /** Optional inline chips rendered before the text input (e.g. type:/#tag pills). */
  chips?: ReactNode
  /** True when any extra chips/filters are active even if `value` is empty (shows Clear button & Escape clears). */
  hasActiveFilters?: boolean
  /** Optional ref to the underlying input element. */
  inputRef?: RefObject<HTMLInputElement | null>
  /** Optional custom input renderer (e.g. `cmdk`'s `<Command.Input>` in the global shell bar). */
  renderInput?: (props: SearchBarInputRenderProps) => ReactNode
  /** The main thing on its window (a picker): taller, with bigger text. */
  large?: boolean
  className?: string
}

/**
 * Seven's canonical search bar — extracted directly from the main shell search bar so every
 * view, modal, and picker shares the exact same look, scope pill (Tab), live count, Escape-to-clear, and × button.
 */
export function SearchBar({
  value,
  onChange,
  onClear,
  onEscapeEmpty,
  onKeyDown,
  onFocus,
  onBlur,
  placeholder = 'Search',
  title,
  active = false,
  scope,
  count,
  total,
  chips,
  hasActiveFilters = false,
  inputRef: externalRef,
  renderInput,
  large = false,
  className
}: SearchBarProps) {
  const internalRef = useRef<HTMLInputElement>(null)
  const ref = externalRef ?? internalRef
  const [focused, setFocused] = useState(false)
  const isLit = active || focused
  const hasAny = value.length > 0 || hasActiveFilters
  const clear = () => (onClear ? onClear() : onChange(''))

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (e.key === 'Tab' && scope) {
      e.preventDefault()
      e.stopPropagation()
      scope.onToggle()
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      if (hasAny) {
        e.stopPropagation()
        clear()
      } else {
        onEscapeEmpty?.()
        ref.current?.blur()
      }
    }
  }

  const inputProps: SearchBarInputRenderProps = {
    ref,
    value,
    onChange,
    onFocus: () => {
      setFocused(true)
      onFocus?.()
    },
    onBlur: () => {
      setFocused(false)
      onBlur?.()
    },
    onKeyDown: handleKeyDown,
    placeholder,
    className: cn('min-w-[3.5rem] flex-1 bg-transparent font-body text-[12.5px] text-ink outline-none placeholder:text-faint', large && 'text-[15px]')
  }

  return (
    <div
      {...skinSurface('field')}
      data-roomy="off"
      title={title}
      onClick={() => ref.current?.focus()}
      className={cn(
        'flex min-h-7 max-w-full cursor-text flex-wrap items-center gap-1.5 border px-2 py-0.5 transition-[border-color,background-color] duration-150',
        isLit ? 'border-accent/50 bg-accent/[0.04]' : 'border-line/40 hover:border-line',
        large && 'min-h-10 gap-2 px-3',
        className
      )}
    >
      {scope?.active ? (
        <Filter className={cn('h-3.5 w-3.5 shrink-0', isLit || hasAny ? 'text-accent' : 'text-dim')} />
      ) : (
        <SearchIcon className={cn('h-3.5 w-3.5 shrink-0', isLit ? 'text-accent' : 'text-dim')} />
      )}
      {scope && (
        <button
          type="button"
          tabIndex={-1}
          title={scope.title ?? `${scope.label} — click or press Tab to switch scope`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation()
            scope.onToggle()
            ref.current?.focus()
          }}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-6 transition-colors cursor-pointer',
            scope.active
              ? 'border-accent/45 bg-accent/12 text-accent hover:border-accent'
              : 'border-line/55 tone-well-40 text-dim hover:border-line hover:text-ink'
          )}
        >
          {scope.label}
        </button>
      )}
      {chips}
      {renderInput ? (
        renderInput(inputProps)
      ) : (
        <input
          ref={inputProps.ref}
          value={inputProps.value}
          onChange={(e) => inputProps.onChange(e.target.value)}
          onFocus={inputProps.onFocus}
          onBlur={inputProps.onBlur}
          onKeyDown={inputProps.onKeyDown}
          placeholder={inputProps.placeholder}
          spellCheck={false}
          className={inputProps.className}
        />
      )}
      {hasAny && count !== undefined && (
        <span className="shrink-0 font-data text-[10px] text-faint">
          {total !== undefined ? `${count}/${total}` : count}
        </span>
      )}
      {hasAny && (
        <button
          type="button"
          tabIndex={-1}
          title="Clear (Esc)"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation()
            clear()
            ref.current?.focus()
          }}
          className="shrink-0 text-faint hover:text-ink cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
