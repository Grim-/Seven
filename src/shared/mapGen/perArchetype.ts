import { mapGeneratorRegistry, type MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'

/**
 * Keeps one thing (a node, a recipe) per generator archetype of `kind`, following the archetype registry
 * live: an archetype a Module or extension adds gets one, one it takes away loses it. `add` registers the
 * thing for an archetype and returns its unregister.
 */
export function perArchetype(kind: MapGeneratorArchetype['kind'], add: (archetype: MapGeneratorArchetype, index: number) => () => void): void {
  const live = new Map<string, { archetype: MapGeneratorArchetype; off: () => void }>()
  const sync = () => {
    const list = mapGeneratorRegistry.list().filter((a) => a.kind === kind)
    const ids = new Set(list.map((a) => a.id))
    for (const [id, entry] of live) {
      if (ids.has(id)) continue
      entry.off()
      live.delete(id)
    }
    list.forEach((archetype, index) => {
      const had = live.get(archetype.id)
      if (had?.archetype === archetype) return
      had?.off()
      live.set(archetype.id, { archetype, off: add(archetype, index) })
    })
  }
  mapGeneratorRegistry.subscribe(sync)
  sync()
}
