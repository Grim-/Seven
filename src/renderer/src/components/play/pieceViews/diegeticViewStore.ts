import { create } from 'zustand'
import type { OpenedPieceView } from './registry'

interface DiegeticViewStore {
  /** Active `OpenedPieceView` bound to each open Play window (`screenId`). */
  activeByScreen: Record<string, OpenedPieceView>
  openForScreen: (screenId: string, opened: OpenedPieceView) => void
  clearScreen: (screenId: string) => void
}

export const useDiegeticViews = create<DiegeticViewStore>((set) => ({
  activeByScreen: {},
  openForScreen: (screenId, opened) =>
    set((s) => ({ activeByScreen: { ...s.activeByScreen, [screenId]: opened } })),
  clearScreen: (screenId) =>
    set((s) => {
      if (!(screenId in s.activeByScreen)) return s
      const { [screenId]: _dropped, ...rest } = s.activeByScreen
      return { activeByScreen: rest }
    })
}))
