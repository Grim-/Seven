import { create } from 'zustand'
import type { MapGraph } from '@shared/mapGraphs'
import { registerMapGraph } from '@shared/mapGen/nodes/library'
import { engine, on } from '../lib/ipc'
import { noteFailure } from './problems'

interface MapGraphStoreState {
  graphs: MapGraph[]
  loaded: boolean
  refresh: () => Promise<void>
  save: (graph: MapGraph) => Promise<MapGraph>
  remove: (id: string) => Promise<boolean>
}

let initialized = false
let dropSaved: (() => void)[] = []

/** Saved graphs join the graph library, so Subgraph nodes can run them. */
function showInLibrary(graphs: MapGraph[]) {
  dropSaved.forEach((drop) => drop())
  dropSaved = graphs.map((g) => registerMapGraph({ id: g.id, label: g.name, description: g.description, group: 'Saved', graph: g }))
}

/** Saved map generator graphs (library kind `mapgraph`, exportable as Seven cards). */
export const useMapGraphStore = create<MapGraphStoreState>((set, get) => ({
  graphs: [],
  loaded: false,
  refresh: async () => {
    const graphs = await engine('mapGraphs.list', {})
    set({ graphs, loaded: true })
    showInLibrary(graphs)
  },
  save: async (graph) => {
    const saved = await engine('mapGraphs.save', { graph })
    await get().refresh()
    return saved
  },
  remove: async (id) => {
    const ok = await engine('mapGraphs.delete', { id })
    await get().refresh()
    return ok
  }
}))

export function ensureMapGraphStoreLoaded(): void {
  if (initialized) return
  initialized = true
  const load = () => void useMapGraphStore.getState().refresh().catch(noteFailure('maps', 'Could not load saved map graphs'))
  load()
  on('mapGraphs.changed', load)
}
