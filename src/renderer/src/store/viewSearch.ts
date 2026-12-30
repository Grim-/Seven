import { useEffect, useRef } from 'react'
import { create } from 'zustand'

export type SearchScope = 'context' | 'global'

export interface ViewSearchTarget {
  id: string
  label: string
  placeholder?: string
  query: string
  setQuery: (q: string) => void
  count?: number
  total?: number
  priority?: number
  /** Puts the cursor in this view's own search bar; the search shortcut then goes there (a picker over the main bar). */
  focus?: () => void
}

interface ViewSearchState {
  targets: ViewSearchTarget[]
  scope: SearchScope
  setScope: (scope: SearchScope) => void
  toggleScope: () => void
  upsert: (target: ViewSearchTarget) => void
  unregister: (id: string) => void
}

export const useViewSearchStore = create<ViewSearchState>((set) => ({
  targets: [],
  scope: 'context',
  setScope: (scope) => set({ scope }),
  toggleScope: () => set((s) => ({ scope: s.scope === 'context' ? 'global' : 'context' })),
  upsert: (target) =>
    set((s) => {
      const idx = s.targets.findIndex((t) => t.id === target.id)
      if (idx === -1) return { targets: [...s.targets, target] }
      const next = s.targets.slice()
      next[idx] = target
      return { targets: next }
    }),
  unregister: (id) =>
    set((s) => ({
      targets: s.targets.filter((t) => t.id !== id)
    }))
}))

/** Return the highest-priority currently mounted contextual search target, or null if the view has none. */
export function useActiveViewSearch(): ViewSearchTarget | null {
  return useViewSearchStore((s) => {
    if (!s.targets.length) return null
    let best = s.targets[s.targets.length - 1]
    for (const t of s.targets) {
      if ((t.priority ?? 0) >= (best.priority ?? 0)) best = t
    }
    return best
  })
}

/**
 * Register a view's filter query with the main nav bar search so the user can filter the active view
 * directly from the primary search bar (or toggle to Global search).
 */
export function useViewSearch(
  target: Omit<ViewSearchTarget, 'setQuery'> & { setQuery: (q: string) => void; enabled?: boolean }
): void {
  const { id, label, placeholder, query, count, total, priority, focus, enabled = true } = target
  const setQueryRef = useRef(target.setQuery)
  setQueryRef.current = target.setQuery

  useEffect(() => {
    if (!enabled) {
      useViewSearchStore.getState().unregister(id)
      return
    }
    useViewSearchStore.getState().upsert({
      id,
      label,
      placeholder,
      query,
      count,
      total,
      priority,
      focus,
      setQuery: (q) => setQueryRef.current(q)
    })
  }, [id, label, placeholder, query, count, total, priority, focus, enabled])

  useEffect(() => {
    return () => useViewSearchStore.getState().unregister(id)
  }, [id])
}
