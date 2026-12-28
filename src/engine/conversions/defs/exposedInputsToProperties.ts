import fs from 'node:fs'
import path from 'node:path'
import '@shared/mapGen'
import { moveExposedInputs, tickedInputs } from '@shared/mapGen/exposedInputs'
import type { MapGraph } from '@shared/mapGraphs'
import { mapGraphStore } from '../../mapGraphs/store'
import { maps } from '../../maps/store'
import { worlds } from '../../worlds/store'
import { outlineEdit } from '@shared/mapLayers'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/** One stored place a map graph is kept, with how to write its moved graph back. */
interface Holder {
  name: string
  file: string
  graph: MapGraph
  write: (graph: MapGraph) => MapGraph | undefined
}

/** Every stored map graph that still ticks inputs: saved graphs, each map's generator, each world map's generator. */
function holders(): Holder[] {
  const saved: Holder[] = mapGraphStore.list().map((g) => ({ name: g.name, file: mapGraphStore.file(g.id), graph: g, write: (graph) => mapGraphStore.save(graph) }))
  const onMaps: Holder[] = maps.list().flatMap((meta) => {
    // A generator is in its map's outline: no chunk is read or written.
    const outline = maps.outline(meta.id)
    const graph = outline?.map.generator
    return outline && graph
      ? [{ name: `${outline.map.name} (map)`, file: maps.file(meta.id), graph, write: (g: MapGraph) => maps.saveParts(outlineEdit(outline, { ...outline.map, generator: g })).generator }]
      : []
  })
  const inWorlds: Holder[] = worlds.list().flatMap((world) =>
    worlds.mapOutlineList(world.id).flatMap(({ use, ...outline }) => {
      const graph = use.instance.generator
      if (!graph) return []
      return [
        {
          name: `${world.name}: ${use.instance.name} (world map)`,
          file: worlds.mapFile(world.id, use.map),
          graph,
          write: (g: MapGraph) => {
            const map = { ...use.instance, generator: g }
            return worlds.saveMapParts(world.id, { ...use, instance: map }, outlineEdit({ ...outline, map: use.instance }, map)).instance.generator
          }
        }
      ]
    })
  )
  return [...saved, ...onMaps, ...inWorlds].filter((h) => moveExposedInputs(h.graph).moved.length > 0)
}

registerConversion({
  id: 'map-graph-exposed-inputs-to-properties',
  domain: 'map-graph-exposed-inputs',
  title: 'Exposed map graph inputs become properties',
  description:
    'A map graph used to show an input where it runs by a tick on the input. Each ticked input becomes an exposed property of the graph, named after the input and starting at its value, given by a Value node wired into it, so a Subgraph node and the recipe runner show it as before. Ticked outputs stay as they are.',
  inspect() {
    const found = holders()
    if (!found.length) return null
    return {
      affects: found.flatMap((h) => {
        const { moved, left } = moveExposedInputs(h.graph)
        return [...moved.map((m) => `${h.name}: ${m}`), ...left.map((m) => `${h.name}: ${m}: stays ticked`)]
      })
    }
  },
  collectBackup() {
    const files = [...new Set(holders().map((h) => h.file))].filter((f) => fs.existsSync(f))
    return files.map((file) => ({ name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) }))
  },
  apply() {
    const found = holders()
    let count = 0
    for (const h of found) {
      const { graph, moved, left } = moveExposedInputs(h.graph)
      const written = h.write(graph)
      if (!written || tickedInputs(written).length !== left.length) throw new Error(`Could not verify the moved inputs of ${h.name}.`)
      count += moved.length
    }
    return { summary: `Made ${count} ticked ${count === 1 ? 'input' : 'inputs'} into properties in ${found.length} ${found.length === 1 ? 'graph' : 'graphs'}.` }
  }
})
