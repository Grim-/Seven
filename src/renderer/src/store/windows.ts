import { create } from 'zustand'
import { sameValue } from '@shared/sameValue'
import { leaveWindow } from './unsaved'

export type WindowApp = 'chats' | 'data' | 'view'

interface WindowsState {
  apps: Record<string, WindowApp>
  locations: Record<string, unknown>
  focused: string | null
  chat: string | null
  home: string | null
  register: (id: string, app: WindowApp) => void
  /** Shows something else in a window, once what is open there and not saved is saved or let go. */
  set: (id: string, location: unknown) => void
  focus: (id: string) => void
  setHome: (id: string) => void
}

export const useWindows = create<WindowsState>((set, get) => ({
  apps: {},
  locations: {},
  focused: null,
  chat: null,
  home: null,
  register: (id, app) => {
    if (get().apps[id] === app) return
    set((s) => ({ apps: { ...s.apps, [id]: app } }))
  },
  set: (id, location) => {
    const go = () => set((s) => ({ locations: { ...s.locations, [id]: location } }))
    if (sameValue(get().locations[id], location)) go()
    else leaveWindow(id, go)
  },
  focus: (id) => set((s) => ({ focused: id, chat: s.apps[id] === 'chats' ? id : s.chat })),
  setHome: (id) => set((s) => ({ home: id, chat: s.chat ?? id }))
}))

export function windowsOf(app: WindowApp): string[] {
  const { apps } = useWindows.getState()
  return Object.keys(apps).filter((id) => apps[id] === app)
}
