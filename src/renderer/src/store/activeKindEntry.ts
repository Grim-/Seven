import { useEffect } from 'react'
import { create } from 'zustand'

export interface ActiveKindEntry {
  id: string
  title: string
}

interface ActiveKindEntryState {
  entries: Record<string, ActiveKindEntry | null>
  set: (kind: string, entry: ActiveKindEntry | null) => void
}

/**
 * Tracks the currently viewed entry inside `whole: true` Kind editors (Storyboards, Themes,
 * Character Studio, Avatars) so the top `KindHeader` Export button always knows the active item.
 */
export const useActiveKindEntry = create<ActiveKindEntryState>((set) => ({
  entries: {},
  set: (kind, entry) =>
    set((s) => {
      const prev = s.entries[kind] ?? null
      if (prev?.id === entry?.id && prev?.title === entry?.title) return s
      return { entries: { ...s.entries, [kind]: entry } }
    })
}))

export function useReportActiveEntry(kind: string, id: string | null | undefined, title: string | null | undefined): void {
  useEffect(() => {
    const cleanId = id?.trim() || ''
    const cleanTitle = title?.trim() || cleanId
    useActiveKindEntry.getState().set(kind, cleanId ? { id: cleanId, title: cleanTitle } : null)
    return () => useActiveKindEntry.getState().set(kind, null)
  }, [kind, id, title])
}
