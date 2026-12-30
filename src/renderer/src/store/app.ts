import { noteFailure } from './problems'
import { create } from 'zustand'
import type { AppInfo, EngineStatus, Settings, ViewId } from '@shared/types'
import { main } from '../lib/ipc'
import { setAtlasTextureBudgetMb } from '../lib/atlasTexturePool'
import { allowedRequest } from '../lib/transport'
import { leaveWindow } from './unsaved'

export interface StartupProgress {
  ready: boolean
  settings: boolean
  engine: boolean
  workspace: boolean
}

interface AppState {
  view: ViewId
  settings: Settings | null
  info: AppInfo | null
  engine: EngineStatus
  startup: StartupProgress
  /** Goes to a view, once what is open in this one and not saved is saved or let go. */
  setView: (view: ViewId) => void
  updateSettings: (patch: Partial<Settings>) => Promise<Settings>
}

export const useApp = create<AppState>((set, get) => ({
  view: 'chat',
  settings: null,
  info: null,
  engine: { state: 'starting', restarts: 0 },
  startup: { ready: false, settings: false, engine: false, workspace: false },
  setView: (view) => {
    const go = () => {
      set({ view })
      if (allowedRequest('main', 'settings.set')) void main('settings.set', { lastView: view }).catch(noteFailure('app', 'Could not remember the open view'))
    }
    const from = get().view
    if (from === view) go()
    else leaveWindow(from, go)
  },
  updateSettings: async (patch) => {
    const current = get().settings
    if (!allowedRequest('main', 'settings.set') && current) {
      const local = { ...current, ...patch }
      set({ settings: local })
      return local
    }
    const settings = await main('settings.set', patch)
    if (typeof settings.atlasTextureBudgetMb === 'number') {
      setAtlasTextureBudgetMb(settings.atlasTextureBudgetMb)
    }
    set({ settings })
    return settings
  }
}))
