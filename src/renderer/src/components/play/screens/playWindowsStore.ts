import { create } from 'zustand'
import { readStored, writeStored } from '../../../lib/stored'

export type PlayPanelSnap = 'left' | 'right' | 'full' | null

export interface PlayPanelGeometry {
  x: number | null
  y: number | null
  w: number
  h: number
  collapsed?: boolean
  snapped?: PlayPanelSnap
  restoreSize?: { w: number; h: number } | null
  stackId?: string | null
  stackOrder?: number
}

interface PersistedLayouts {
  layouts: Record<string, PlayPanelGeometry>
}

const STORAGE_KEY = 'seven.playWindows.v1'

function loadLayouts(): Record<string, PlayPanelGeometry> {
  const saved = readStored<PersistedLayouts | null>(STORAGE_KEY, null)
  return saved?.layouts && typeof saved.layouts === 'object' ? saved.layouts : {}
}

function saveLayouts(layouts: Record<string, PlayPanelGeometry>): void {
  writeStored(STORAGE_KEY, { layouts })
}

interface PlayWindowsStore {
  /** Currently open screen IDs in z-order (last item is frontmost). */
  openIds: string[]
  /** Active visible screen ID inside each stackId. */
  stackActive: Record<string, string>
  /** Persisted per-screen geometry, snap, collapse, and stack membership. */
  layouts: Record<string, PlayPanelGeometry>

  openWindow: (id: string, defaultSize?: { w: number; h: number }) => void
  toggleWindow: (id: string, defaultSize?: { w: number; h: number }) => void
  closeWindow: (id: string) => void
  closeAll: () => void
  focusWindow: (id: string) => void
  updateLayout: (id: string, patch: Partial<PlayPanelGeometry>, fallback?: { w: number; h: number }) => void
  resetLayout: (id: string, defaultSize: { w: number; h: number }) => void
  setStackActive: (stackId: string, screenId: string) => void
  stackOnto: (draggedId: string, targetId: string) => void
  popOutOfStack: (screenId: string, at?: { x: number; y: number }) => void
}

export const usePlayWindows = create<PlayWindowsStore>((set) => ({
  openIds: [],
  stackActive: {},
  layouts: loadLayouts(),

  openWindow: (id, defaultSize) =>
    set((s) => {
      const nextOpen = [...s.openIds.filter((x) => x !== id), id]
      const cur = s.layouts[id]
      const nextLayouts = cur
        ? cur.collapsed
          ? { ...s.layouts, [id]: { ...cur, collapsed: false } }
          : s.layouts
        : {
            ...s.layouts,
            [id]: {
              x: null,
              y: null,
              w: defaultSize?.w ?? 640,
              h: defaultSize?.h ?? 540,
              collapsed: false,
              snapped: null,
              stackId: null,
              stackOrder: 0
            }
          }
      const nextStackActive = cur?.stackId ? { ...s.stackActive, [cur.stackId]: id } : s.stackActive
      if (nextLayouts !== s.layouts) saveLayouts(nextLayouts)
      return { openIds: nextOpen, layouts: nextLayouts, stackActive: nextStackActive }
    }),

  toggleWindow: (id, defaultSize) =>
    set((s) => {
      if (s.openIds.includes(id)) {
        const cur = s.layouts[id]
        // If it's hidden behind another tab in a stack, bring it forward instead of closing
        if (cur?.stackId && s.stackActive[cur.stackId] && s.stackActive[cur.stackId] !== id) {
          return {
            openIds: [...s.openIds.filter((x) => x !== id), id],
            stackActive: { ...s.stackActive, [cur.stackId]: id }
          }
        }
        return { openIds: s.openIds.filter((x) => x !== id) }
      }
      const cur = s.layouts[id]
      const nextLayouts = cur
        ? { ...s.layouts, [id]: { ...cur, collapsed: false } }
        : {
            ...s.layouts,
            [id]: {
              x: null,
              y: null,
              w: defaultSize?.w ?? 640,
              h: defaultSize?.h ?? 540,
              collapsed: false,
              snapped: null,
              stackId: null,
              stackOrder: 0
            }
          }
      const nextStackActive = cur?.stackId ? { ...s.stackActive, [cur.stackId]: id } : s.stackActive
      saveLayouts(nextLayouts)
      return { openIds: [...s.openIds, id], layouts: nextLayouts, stackActive: nextStackActive }
    }),

  closeWindow: (id) =>
    set((s) => {
      const nextOpen = s.openIds.filter((x) => x !== id)
      const cur = s.layouts[id]
      if (cur?.stackId) {
        const siblings = nextOpen.filter((x) => s.layouts[x]?.stackId === cur.stackId)
        const nextStackActive = { ...s.stackActive }
        if (siblings.length > 0 && nextStackActive[cur.stackId] === id) {
          nextStackActive[cur.stackId] = siblings[0]
        }
        return { openIds: nextOpen, stackActive: nextStackActive }
      }
      return { openIds: nextOpen }
    }),

  closeAll: () => set({ openIds: [] }),

  focusWindow: (id) =>
    set((s) => {
      if (!s.openIds.includes(id)) return s
      const cur = s.layouts[id]
      return {
        openIds: [...s.openIds.filter((x) => x !== id), id],
        ...(cur?.stackId ? { stackActive: { ...s.stackActive, [cur.stackId]: id } } : {})
      }
    }),

  updateLayout: (id, patch, fallback) =>
    set((s) => {
      const prev: PlayPanelGeometry = s.layouts[id] ?? {
        x: null,
        y: null,
        w: fallback?.w ?? 640,
        h: fallback?.h ?? 540,
        collapsed: false,
        snapped: null,
        stackId: null,
        stackOrder: 0
      }
      const next = { ...prev, ...patch }
      const nextLayouts: Record<string, PlayPanelGeometry> = { ...s.layouts, [id]: next }
      // Keep stacked siblings synced on x/y/snapped/collapsed while preserving each tab's own w/h!
      if (next.stackId && ('x' in patch || 'y' in patch || 'snapped' in patch || 'collapsed' in patch)) {
        for (const [otherId, other] of Object.entries(nextLayouts)) {
          if (otherId === id || other.stackId !== next.stackId) continue
          nextLayouts[otherId] = {
            ...other,
            ...('x' in patch ? { x: next.x } : {}),
            ...('y' in patch ? { y: next.y } : {}),
            ...('snapped' in patch ? { snapped: next.snapped } : {}),
            ...('collapsed' in patch ? { collapsed: next.collapsed } : {})
          }
        }
      }
      saveLayouts(nextLayouts)
      return { layouts: nextLayouts }
    }),

  resetLayout: (id, defaultSize) =>
    set((s) => {
      const nextLayouts: Record<string, PlayPanelGeometry> = {
        ...s.layouts,
        [id]: {
          x: null,
          y: null,
          w: defaultSize.w,
          h: defaultSize.h,
          collapsed: false,
          snapped: null,
          restoreSize: null,
          stackId: null,
          stackOrder: 0
        }
      }
      saveLayouts(nextLayouts)
      return { layouts: nextLayouts }
    }),

  setStackActive: (stackId, screenId) =>
    set((s) => ({
      stackActive: { ...s.stackActive, [stackId]: screenId },
      openIds: s.openIds.includes(screenId) ? [...s.openIds.filter((x) => x !== screenId), screenId] : s.openIds
    })),

  stackOnto: (draggedId, targetId) =>
    set((s) => {
      if (draggedId === targetId) return s
      const target = s.layouts[targetId]
      const dragged = s.layouts[draggedId]
      if (!target || !dragged) return s
      const stackId = target.stackId || `stack:${targetId}`
      const existingInStack = Object.entries(s.layouts).filter(([, l]) => l.stackId === stackId)
      const maxOrder = existingInStack.reduce((m, [, l]) => Math.max(m, l.stackOrder ?? 0), 0)
      const nextLayouts: Record<string, PlayPanelGeometry> = {
        ...s.layouts,
        [targetId]: { ...target, stackId, stackOrder: target.stackOrder ?? 0 },
        [draggedId]: {
          ...dragged,
          x: target.x,
          y: target.y,
          snapped: target.snapped ?? null,
          collapsed: target.collapsed ?? false,
          stackId,
          stackOrder: maxOrder + 1
        }
      }
      saveLayouts(nextLayouts)
      return {
        layouts: nextLayouts,
        stackActive: { ...s.stackActive, [stackId]: draggedId },
        openIds: [...s.openIds.filter((x) => x !== draggedId), draggedId]
      }
    }),

  popOutOfStack: (screenId, at) =>
    set((s) => {
      const cur = s.layouts[screenId]
      if (!cur?.stackId) return s
      const stackId = cur.stackId
      const nextLayouts: Record<string, PlayPanelGeometry> = {
        ...s.layouts,
        [screenId]: {
          ...cur,
          stackId: null,
          stackOrder: 0,
          snapped: null,
          x: at ? Math.round(at.x) : cur.x !== null ? cur.x + 28 : null,
          y: at ? Math.round(at.y) : cur.y !== null ? cur.y + 28 : null
        }
      }
      // If only 1 item remains in that stack, dissolve the stack cleanly
      const remaining = Object.entries(nextLayouts).filter(([, l]) => l.stackId === stackId)
      if (remaining.length === 1) {
        const [lastId, lastLayout] = remaining[0]
        nextLayouts[lastId] = { ...lastLayout, stackId: null, stackOrder: 0 }
      }
      const nextStackActive = { ...s.stackActive }
      const openSiblings = s.openIds.filter((id) => id !== screenId && nextLayouts[id]?.stackId === stackId)
      if (openSiblings.length > 0) nextStackActive[stackId] = openSiblings[0]
      else delete nextStackActive[stackId]
      saveLayouts(nextLayouts)
      return {
        layouts: nextLayouts,
        stackActive: nextStackActive,
        openIds: [...s.openIds.filter((x) => x !== screenId), screenId]
      }
    })
}))

/**
 * Snaps a window to a half or the whole screen, keeping its own size to come back to, or puts it back to that size
 * when `zone` is null. `at` is where a snap leaves it once it is dragged away.
 */
export function snapPlayWindow(id: string, zone: PlayPanelSnap, fallback: { w: number; h: number }, at?: { x: number; y: number }): void {
  const { layouts, updateLayout } = usePlayWindows.getState()
  const cur = layouts[id]
  if (!zone) {
    updateLayout(id, { snapped: null, ...(cur?.restoreSize ? { w: cur.restoreSize.w, h: cur.restoreSize.h, restoreSize: null } : {}) }, fallback)
    return
  }
  updateLayout(
    id,
    {
      snapped: zone,
      collapsed: false,
      restoreSize: cur?.snapped ? cur.restoreSize : { w: cur?.w ?? fallback.w, h: cur?.h ?? fallback.h },
      ...(at ? { x: at.x, y: at.y } : {})
    },
    fallback
  )
}

/** Opens a window full screen, or puts a full-screen one back to its own size. */
export function togglePlayWindowFull(id: string, fallback: { w: number; h: number }): void {
  const s = usePlayWindows.getState()
  const full = s.openIds.includes(id) && s.layouts[id]?.snapped === 'full'
  if (!full) s.openWindow(id, fallback)
  snapPlayWindow(id, full ? null : 'full', fallback)
}
