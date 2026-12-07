import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Maximize2 } from 'lucide-react'
import { referencesIn } from '@shared/text'
import { cn } from '../../../lib/cn'
import { FloatingHints, useReferenceHints } from '../../chat/Commands'
import { withReferences } from '../../chat/References'
import { MarkdownEditor } from '../../data/MarkdownEditor'
import { Modal } from '../../ui'

const VAR_CHIP_RE = /\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}/

function hasChips(text: string): boolean {
  return referencesIn(text).length > 0 || VAR_CHIP_RE.test(text)
}

/**
 * Zero-lag single-line input with live `@kind:Name` AND `{{var}}` autocomplete linkchips.
 * Buffers typing in local state and commits to parent on blur / Enter / short idle debounce
 * so heavy parent graph views never lag on every keystroke.
 */
export function StoryLinkInput({
  value,
  onValue,
  placeholder,
  className,
  disabled,
  readOnly,
  title,
  debounceMs = 260,
  expandable = true
}: {
  value: string
  onValue: (next: string) => void
  placeholder?: string
  className?: string
  disabled?: boolean
  readOnly?: boolean
  title?: string
  debounceMs?: number
  /** Show a subtle non-blocking corner expand icon that opens a spacious modal Markdown editor (auto-saves on debounce/close). */
  expandable?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const [focused, setFocused] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [caret, setCaret] = useState(0)
  const [pick, setPick] = useState(0)
  const [hiddenAt, setHiddenAt] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const latestDraftRef = useRef(draft)
  const lastCommittedRef = useRef(value)
  const onValueRef = useRef(onValue)
  const timerRef = useRef<number | null>(null)
  latestDraftRef.current = draft
  onValueRef.current = onValue

  // Sync external changes when not actively typing or editing in modal
  useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value
      if (!focused && !expanded) setDraft(value)
    }
  }, [value, focused, expanded])

  const commitNow = (next: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (next === lastCommittedRef.current) return
    lastCommittedRef.current = next
    onValueRef.current(next)
  }

  const scheduleCommit = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      commitNow(latestDraftRef.current)
    }, debounceMs)
  }

  // Flush any pending unsaved keystrokes on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
        if (latestDraftRef.current !== lastCommittedRef.current) {
          onValueRef.current(latestDraftRef.current)
        }
      }
    }
  }, [])

  const applyHintText = (nextPrefix: string) => {
    const nextVal = nextPrefix + draft.slice(caret)
    setDraft(nextVal)
    setCaret(nextPrefix.length)
    commitNow(nextVal)
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.setSelectionRange(nextPrefix.length, nextPrefix.length)
    })
  }

  const found = useReferenceHints(focused ? draft.slice(0, caret) : '', applyHintText)
  const keys = found.map((h) => h.key).join('|')
  useEffect(() => setPick(0), [keys])
  const hints = focused && hiddenAt !== `${caret}:${keys}` ? found : []
  const current = Math.min(pick, Math.max(0, hints.length - 1))

  const showChips = !focused && hasChips(draft)

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (hints.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setPick((current + (e.key === 'ArrowDown' ? 1 : hints.length - 1)) % hints.length)
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        hints[current]?.apply()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setHiddenAt(`${caret}:${keys}`)
        return
      }
    }
    if (e.key === 'Enter') {
      commitNow(draft)
      inputRef.current?.blur()
    }
  }

  const canExpand = expandable && !disabled && !readOnly

  const closeModal = () => {
    commitNow(latestDraftRef.current)
    setExpanded(false)
  }

  return (
    <div ref={wrapRef} className="group/sli relative min-w-0 flex-1">
      {showChips && (
        <div
          role="textbox"
          tabIndex={0}
          title={title ?? 'Click to edit · supports @links and {{vars}}'}
          onClick={() => {
            if (disabled || readOnly) return
            setFocused(true)
            requestAnimationFrame(() => {
              inputRef.current?.focus()
              inputRef.current?.setSelectionRange(draft.length, draft.length)
            })
          }}
          onFocus={() => {
            if (disabled || readOnly) return
            setFocused(true)
            requestAnimationFrame(() => inputRef.current?.focus())
          }}
          className={cn(
            'flex min-h-7 w-full flex-wrap items-center gap-0.5 border border-line/55 tone-well-70 px-2 py-0.5 font-ui text-[11px] text-ink cursor-text hover:border-line',
            canExpand && 'pr-7',
            className
          )}
        >
          {withReferences(draft)}
        </div>
      )}

      {focused && hints.length > 0 && (
        <FloatingHints
          anchor={wrapRef}
          hints={hints}
          selected={current}
          onSelect={setPick}
          onClose={() => setHiddenAt(`${caret}:${keys}`)}
        />
      )}

      <input
        ref={inputRef}
        type="text"
        value={draft}
        disabled={disabled}
        readOnly={readOnly}
        title={title}
        placeholder={placeholder}
        onChange={(e) => {
          const next = e.target.value
          setDraft(next)
          setCaret(e.target.selectionStart ?? next.length)
          scheduleCommit()
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
        onFocus={(e) => {
          setFocused(true)
          setCaret(e.currentTarget.selectionStart ?? draft.length)
        }}
        onBlur={() => {
          setFocused(false)
          commitNow(latestDraftRef.current)
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          'h-7 w-full border border-line/55 tone-well-70 px-2 font-ui text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none',
          canExpand && 'pr-7',
          className,
          showChips && 'hidden'
        )}
      />

      {canExpand && (
        <button
          type="button"
          tabIndex={-1}
          title="Expand in modal Markdown editor (auto-saves on change & close)"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation()
            setFocused(false)
            setExpanded(true)
          }}
          className="absolute right-1 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center text-faint opacity-55 transition-opacity hover:text-accent group-hover/sli:opacity-100 focus:opacity-100 cursor-pointer"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      )}

      {expanded && (
        <Modal open title={title || placeholder || 'Edit Text'} onClose={closeModal} wide>
          <div className="flex flex-col gap-2">
            <MarkdownEditor
              value={draft}
              onValue={(next) => {
                setDraft(next)
                latestDraftRef.current = next
                scheduleCommit()
              }}
              onBlur={() => commitNow(latestDraftRef.current)}
              placeholder={placeholder}
              className="min-h-[260px]"
            />
            <div className="flex items-center justify-between text-[10.5px] text-dim">
              <span>Auto-saves as you type and on close · supports @links and {`{{vars}}`}</span>
              <button
                type="button"
                onClick={closeModal}
                className="border border-accent/60 bg-accent/15 px-3 py-1 font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

/**
 * Debounced wrapper around Seven's `MarkdownEditor` so long prose editing in storyboard
 * inspectors never causes full graph re-renders on every keystroke while still supporting
 * instant `@kind:Name` and `{{var}}` linkchips + autocomplete.
 */
export function StoryMarkdownInput({
  value,
  onValue,
  placeholder,
  className,
  compact = true,
  debounceMs = 280
}: {
  value: string
  onValue: (next: string) => void
  placeholder?: string
  className?: string
  compact?: boolean
  debounceMs?: number
}) {
  const [draft, setDraft] = useState(value)
  const [expanded, setExpanded] = useState(false)
  const latestRef = useRef(draft)
  const lastCommittedRef = useRef(value)
  const onValueRef = useRef(onValue)
  const timerRef = useRef<number | null>(null)
  latestRef.current = draft
  onValueRef.current = onValue

  useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value
      if (!expanded) setDraft(value)
    }
  }, [value, expanded])

  const commitNow = (next: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (next === lastCommittedRef.current) return
    lastCommittedRef.current = next
    onValueRef.current(next)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
        if (latestRef.current !== lastCommittedRef.current) {
          onValueRef.current(latestRef.current)
        }
      }
    }
  }, [])

  const closeModal = () => {
    commitNow(latestRef.current)
    setExpanded(false)
  }

  return (
    <div className="group/smd relative">
      <MarkdownEditor
        compact={compact}
        value={draft}
        onValue={(next) => {
          setDraft(next)
          latestRef.current = next
          if (timerRef.current !== null) window.clearTimeout(timerRef.current)
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null
            commitNow(latestRef.current)
          }, debounceMs)
        }}
        onBlur={() => commitNow(latestRef.current)}
        placeholder={placeholder}
        className={className}
      />
      <button
        type="button"
        tabIndex={-1}
        title="Expand in modal Markdown editor (auto-saves on change & close)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation()
          setExpanded(true)
        }}
        className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center border border-line/45 tone-panel-85 text-faint opacity-60 transition-opacity hover:border-accent hover:text-accent group-hover/smd:opacity-100 cursor-pointer"
      >
        <Maximize2 className="h-3 w-3" />
      </button>
      {expanded && (
        <Modal open title={placeholder || 'Edit Markdown'} onClose={closeModal} wide>
          <div className="flex flex-col gap-2">
            <MarkdownEditor
              value={draft}
              onValue={(next) => {
                setDraft(next)
                latestRef.current = next
                if (timerRef.current !== null) window.clearTimeout(timerRef.current)
                timerRef.current = window.setTimeout(() => {
                  timerRef.current = null
                  commitNow(latestRef.current)
                }, debounceMs)
              }}
              onBlur={() => commitNow(latestRef.current)}
              placeholder={placeholder}
              className="min-h-[300px]"
            />
            <div className="flex items-center justify-between text-[10.5px] text-dim">
              <span>Auto-saves as you type and on close · supports @links and {`{{vars}}`}</span>
              <button
                type="button"
                onClick={closeModal}
                className="border border-accent/60 bg-accent/15 px-3 py-1 font-ui text-[11px] font-semibold text-accent hover:bg-accent hover:text-on-accent cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
