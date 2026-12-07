import { create } from 'zustand'
import { BUILTIN_VFX_PREFABS, builtinVfxPrefab, type VfxPrefab } from '@shared/vfx'
import { engine, on } from '../lib/ipc'

interface VfxPrefabStoreState {
  prefabs: VfxPrefab[]
  loaded: boolean
  refresh: () => Promise<void>
  save: (prefab: VfxPrefab, previousId?: string | null) => Promise<VfxPrefab>
  remove: (id: string) => Promise<boolean>
  resolve: (id: string | null | undefined) => VfxPrefab | null
}

let initialized = false

export const useVfxPrefabStore = create<VfxPrefabStoreState>((set, get) => ({
  prefabs: [...BUILTIN_VFX_PREFABS],
  loaded: false,
  refresh: async () => {
    try {
      const list = await engine('vfx.list', {})
      set({ prefabs: list, loaded: true })
    } catch {
      set({ loaded: true })
    }
  },
  save: async (prefab, previousId = null) => {
    const saved = await engine('vfx.save', { prefab, previousId })
    await get().refresh()
    return saved
  },
  remove: async (id) => {
    const ok = await engine('vfx.delete', { id })
    await get().refresh()
    return ok
  },
  resolve: (id) => {
    const key = String(id || '').trim().toLowerCase()
    if (!key) return null
    return get().prefabs.find((p) => p.id.toLowerCase() === key) ?? builtinVfxPrefab(key)
  }
}))

export function ensureVfxPrefabStoreLoaded(): void {
  if (initialized) return
  initialized = true
  void useVfxPrefabStore.getState().refresh()
  on('vfx.changed', () => {
    void useVfxPrefabStore.getState().refresh()
  })
}
