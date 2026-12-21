import '@shared/mapGen'
import { setMapGenHost } from '@shared/mapGen/host'
import { activeUse } from '@shared/mapGen/mapRef'
import { registerMapGraph } from '@shared/mapGen/nodes/library'
import { maps } from '../maps/store'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { mapGraphStore } from './store'
import {vaultStatus} from "../vault";

let version = 0
const bump = () => {
  version++
}
maps.on('changed', bump)
worlds.on('changed', bump)
saves.on('changed', bump)

/** Map graphs run in the engine too (Logic Boards, Storyboards): stored maps come straight from the stores. Pictures need the window. */
setMapGenHost({
  version: () => version,
  async findMap(ref) {
    if (ref.kind === 'blueprint') return { data: maps.get(ref.map) ?? null, key: `map:${ref.map}` }
    if (!worlds.exists(ref.world)) return { data: null, key: `world:${ref.world}` }
    const uses = worlds.mapUses(ref.world)
    if (ref.kind === 'world') return { data: uses.find((u) => u.map === ref.map)?.instance ?? null, key: `world:${ref.world}:${ref.map}` }
    const use = activeUse(worlds.meta(ref.world), uses)
    return { data: use?.instance ?? null, key: `world:${ref.world}:${use?.map ?? ''}` }
  }
})

let dropSaved: (() => void)[] = []
/** Saved graphs join the graph library, so Subgraph nodes and Logic Boards can run them here too. */
export function syncSavedMapGraphs(): void {
  if (!vaultStatus().unlocked) return
  dropSaved.forEach((drop) => drop())
  dropSaved = mapGraphStore.list().map((g) => registerMapGraph({ id: g.id, label: g.name, description: g.description, group: 'Saved', graph: g }))
}
syncSavedMapGraphs()
mapGraphStore.on('changed', syncSavedMapGraphs)
