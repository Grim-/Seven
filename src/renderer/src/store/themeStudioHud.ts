import { create } from 'zustand'

export type ThemeSlateId = 'element' | 'colours' | 'type' | 'chrome' | 'frame' | 'scene' | 'audio'

export type FrameScope = 'global' | 'surface'

interface ThemeStudioHudState {
  open: boolean
  themeId: string | null
  inspectMode: boolean
  selectedSurface: string
  frameScope: FrameScope
  openSlates: ThemeSlateId[]
  zOrder: ThemeSlateId[]
  openHud: (themeId?: string | null) => void
  closeHud: () => void
  setThemeId: (themeId: string | null) => void
  toggleInspect: (force?: boolean) => void
  selectSurface: (surfaceId: string, openElementSlate?: boolean) => void
  openFrameFor: (scope: FrameScope) => void
  setFrameScope: (scope: FrameScope) => void
  toggleSlate: (id: ThemeSlateId, force?: boolean) => void
  focusSlate: (id: ThemeSlateId) => void
  closeSlate: (id: ThemeSlateId) => void
}

export const useThemeStudioHud = create<ThemeStudioHudState>((set) => ({
  open: false,
  themeId: null,
  inspectMode: false,
  selectedSurface: 'panel',
  frameScope: 'global',
  openSlates: ['element'],
  zOrder: ['element'],

  openHud: (themeId) =>
    set((s) => ({
      open: true,
      themeId: themeId !== undefined ? themeId : s.themeId,
      openSlates: s.openSlates.length ? s.openSlates : ['element'],
      zOrder: s.zOrder.length ? s.zOrder : ['element']
    })),

  closeHud: () => set({ open: false, inspectMode: false }),

  setThemeId: (themeId) => set({ themeId }),

  toggleInspect: (force) => set((s) => ({ inspectMode: force !== undefined ? force : !s.inspectMode })),

  selectSurface: (surfaceId, openElementSlate = true) =>
    set((s) => {
      const openSlates: ThemeSlateId[] =
        openElementSlate && !s.openSlates.includes('element') ? [...s.openSlates, 'element'] : s.openSlates
      const zOrder: ThemeSlateId[] = openElementSlate
        ? [...s.zOrder.filter((z) => z !== 'element'), 'element']
        : s.zOrder
      return { selectedSurface: surfaceId, inspectMode: false, openSlates, zOrder }
    }),

  openFrameFor: (scope) =>
    set((s) => ({
      frameScope: scope,
      openSlates: s.openSlates.includes('frame') ? s.openSlates : [...s.openSlates, 'frame'],
      zOrder: [...s.zOrder.filter((z) => z !== 'frame'), 'frame']
    })),

  setFrameScope: (frameScope) => set({ frameScope }),

  toggleSlate: (id, force) =>
    set((s) => {
      const isOpen = s.openSlates.includes(id)
      const shouldOpen = force !== undefined ? force : !isOpen
      if (shouldOpen) {
        return {
          openSlates: isOpen ? s.openSlates : [...s.openSlates, id],
          zOrder: [...s.zOrder.filter((z) => z !== id), id]
        }
      }
      return {
        openSlates: s.openSlates.filter((x) => x !== id),
        zOrder: s.zOrder.filter((x) => x !== id)
      }
    }),

  focusSlate: (id) =>
    set((s) => ({
      zOrder: [...s.zOrder.filter((z) => z !== id), id]
    })),

  closeSlate: (id) =>
    set((s) => ({
      openSlates: s.openSlates.filter((x) => x !== id),
      zOrder: s.zOrder.filter((x) => x !== id)
    }))
}))
