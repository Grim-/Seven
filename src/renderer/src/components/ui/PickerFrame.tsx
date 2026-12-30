import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useViewSearch } from '../../store/viewSearch'
import { PickerContext, type PickerFacts, type PickerKeys, type PickerState } from './pickerContext'
import type { SearchBarScope } from './SearchBar'
import { TokenFilterInput } from './TokenFilterInput'

const NOTHING: PickerFacts = { typeOptions: [], tagOptions: [], count: 0, total: 0 }

/**
 * The inside of every picker: one search bar over whatever is on show, a rail of places to look, and the
 * things themselves. Any `KindShell` inside uses this search bar and puts its sort and view buttons beside
 * it. It opens ready to type: arrows move, Enter picks, Tab switches where it searches, Escape clears then closes.
 */
export function PickerFrame({
  label,
  placeholder,
  scope,
  hereOnly = false,
  rail,
  footer,
  onClose,
  children
}: {
  /** What is being picked from, as the main search bar names it. */
  label: string
  placeholder: string
  scope?: SearchBarScope
  hereOnly?: boolean
  rail?: ReactNode
  footer?: ReactNode
  onClose?: () => void
  children: ReactNode
}) {
  const [query, setQuery] = useState('')
  const [types, setTypes] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [facts, setFacts] = useState(NOTHING)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const keys = useRef<PickerKeys | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const publish = useCallback((next: PickerFacts) => setFacts(next), [])
  const state = useMemo<PickerState>(() => ({ query, setQuery, types, setTypes, tags, setTags, hereOnly, tools, publish, keys }), [query, types, tags, hereOnly, tools, publish])

  const focus = useCallback(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) focus()
  }, [focus])

  useViewSearch({ id: 'picker', label, placeholder, query, setQuery, count: facts.count, total: facts.total, priority: 20, focus })

  const onKeys = (e: KeyboardEvent<HTMLInputElement>) => {
    const did = e.key === 'Enter' ? keys.current?.open() : keys.current?.move(e.key)
    if (did) e.preventDefault()
  }

  /** Typing or arrowing anywhere in the picker works as if the search bar had the cursor. */
  const onStray = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (e.defaultPrevented || !e.currentTarget.contains(target) || target.closest('input, textarea, select, [contenteditable="true"]')) return
    if (keys.current?.move(e.key)) return e.preventDefault()
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) input.current?.focus()
  }

  return (
    <PickerContext.Provider value={state}>
      <div onKeyDown={onStray} className="flex min-h-0 flex-1 flex-col">
        <div className="relative z-10 flex shrink-0 items-center gap-1.5 p-3">
          <TokenFilterInput
            large
            compact
            quiet
            inputRef={input}
            value={query}
            onChange={setQuery}
            types={types}
            onTypesChange={setTypes}
            tags={tags}
            onTagsChange={setTags}
            typeOptions={facts.typeOptions}
            tagOptions={facts.tagOptions}
            scope={scope}
            count={facts.count}
            placeholder={placeholder}
            onKeyDown={onKeys}
            onEscapeEmpty={onClose}
            className="min-w-0 flex-1"
          />
          <div ref={setTools} className="flex shrink-0 items-center" />
          {onClose && (
            <button type="button" title="Close (Esc)" onClick={onClose} className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-dim hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex min-h-0 flex-1 phone:flex-col">
          {rail && <aside className="flex min-h-0 w-52 shrink-0 flex-col pl-1 phone:max-h-40 phone:w-full">{rail}</aside>}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">{children}</div>
        </div>
        {footer && <div className="flex shrink-0 items-center gap-2 border-t border-line/30 px-3 py-2 tablet:flex-wrap phone:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </PickerContext.Provider>
  )
}
