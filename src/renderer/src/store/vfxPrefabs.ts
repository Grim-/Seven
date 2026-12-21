import { create } from 'zustand'
import type { VfxPrefab } from '@shared/vfx'
import { vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import { runVfxGraph } from '@shared/vfx/graph/prefab'
import type { VfxGraph } from '@shared/vfxGraphs'
import { engine, on } from '../lib/ipc'
import { noteFailure } from './problems'

interface VfxPrefabStoreState {
  /** Every VFX graph: saved ones, then built-in and Module recipes not saved over. */
  graphs: VfxGraph[]
  /** What each graph plays, in the same order: what `VfxEngine` and the pickers use. */
  prefabs: VfxPrefab[]
  loaded: boolean
  refresh: () => Promise<void>
  save: (graph: VfxGraph, previousId?: string | null) => Promise<VfxGraph>
  remove: (id: string) => Promise<boolean>
  resolve: (id: string | null | undefined) => VfxPrefab | null
}

let initialized = false
/** The engine's list at the last refresh; Module recipes are merged in whenever they change. */
let saved: VfxGraph[] = []

/** The engine's graphs plus the recipes only this window has (registered by Modules). */
async function publish(): Promise<void> {
  const ids = new Set(saved.map((g) => g.id))
  const graphs = [...saved, ...vfxRecipeRegistry.list().flatMap((r) => (ids.has(r.id) ? [] : [r.build()]))]
  const prefabs = await Promise.all(graphs.map(async (g) => (await runVfxGraph(g)).prefab))
  useVfxPrefabStore.setState({ graphs, prefabs, loaded: true })
}

export const useVfxPrefabStore = create<VfxPrefabStoreState>((_set, get) => ({
  graphs: [],
  prefabs: [],
  loaded: false,
  refresh: async () => {
    try {
      saved = await engine('vfx.list', {})
    } catch (err) {
      noteFailure('vfx', 'Could not list VFX prefabs')(err)
    }
    await publish()
  },
  save: async (graph, previousId = null) => {
    const result = await engine('vfx.save', { graph, previousId })
    await get().refresh()
    return result
  },
  remove: async (id) => {
    const ok = await engine('vfx.delete', { id })
    await get().refresh()
    return ok
  },
  resolve: (id) => {
    const key = String(id || '').trim().toLowerCase()
    if (!key) return null
    return get().prefabs.find((p) => p.id.toLowerCase() === key) ?? null
  }
}))

export function ensureVfxPrefabStoreLoaded(): void {
  if (initialized) return
  initialized = true
  const load = () => void useVfxPrefabStore.getState().refresh().catch(noteFailure('vfx', 'Could not load saved VFX graphs'))
  load()
  on('vfx.changed', load)
  vfxRecipeRegistry.subscribe(() => {
    void publish()
  })
}
