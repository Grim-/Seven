import { useMemo, useRef, useState } from 'react'

export interface ClickMods {
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

/**
 * Multi-select over an ordered list of ids: Ctrl/Cmd-click toggles, Shift-click adds the range from the
 * last picked, and while anything is selected a plain click toggles too (touch-friendly).
 * Ids that leave `order` (filtered out, deleted) drop out of the selection.
 */
export function useMultiSelect(order: readonly string[]) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set())
  const anchor = useRef<string | null>(null)
  const selected = useMemo(() => new Set(order.filter((id) => picked.has(id))), [order, picked])

  const toggle = (id: string) => {
    anchor.current = id
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const extendTo = (id: string) => {
    const from = anchor.current ? order.indexOf(anchor.current) : -1
    const to = order.indexOf(id)
    if (from < 0 || to < 0) return toggle(id)
    const range = order.slice(Math.min(from, to), Math.max(from, to) + 1)
    setPicked((prev) => new Set([...prev, ...range]))
  }

  /** Handles a click as selection when a modifier is held or something is selected; false means it is a plain click. */
  const click = (id: string, e: ClickMods): boolean => {
    if (e.shiftKey) extendTo(id)
    else if (e.ctrlKey || e.metaKey || selected.size > 0) toggle(id)
    else return false
    return true
  }

  const selectAll = () => setPicked(new Set(order))
  const clear = () => {
    anchor.current = null
    setPicked(new Set())
  }

  return { selected, isSelected: (id: string) => selected.has(id), toggle, click, selectAll, clear }
}
