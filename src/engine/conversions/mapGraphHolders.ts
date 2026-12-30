import fs from 'node:fs'
import path from 'node:path'
import type { MapGraph } from '@shared/mapGraphs'
import { outlineEdit } from '@shared/mapLayers'
import { mapGraphStore } from '../mapGraphs/store'
import { maps } from '../maps/store'
import type { ArchiveFileInput } from '../portability/archive'
import { readBytes } from '../util/fs'
import { dataRoot } from '../util/paths'
import { worlds } from '../worlds/store'

/** One stored place a map graph is kept, with how to write its changed graph back. */
export interface MapGraphHolder {
  name: string
  file: string
  graph: MapGraph
  write: (graph: MapGraph) => MapGraph | undefined
}

/** Every stored map graph: saved graphs, each map's generator, each world map's generator. */
export function mapGraphHolders(): MapGraphHolder[] {
  const saved: MapGraphHolder[] = mapGraphStore.list().map((g) => ({ name: g.name, file: mapGraphStore.file(g.id), graph: g, write: (graph) => mapGraphStore.save(graph) }))
  const onMaps: MapGraphHolder[] = maps.list().flatMap((meta) => {
    // A generator is in its map's outline: no chunk is read or written.
    const outline = maps.outline(meta.id)
    const graph = outline?.map.generator
    return outline && graph
      ? [{ name: `${outline.map.name} (map)`, file: maps.file(meta.id), graph, write: (g: MapGraph) => maps.saveParts(outlineEdit(outline, { ...outline.map, generator: g })).generator }]
      : []
  })
  const inWorlds: MapGraphHolder[] = worlds.list().flatMap((world) =>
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
  return [...saved, ...onMaps, ...inWorlds]
}

/** The files these graphs are kept in, for a conversion's backup. */
export const holderBackup = (holders: readonly MapGraphHolder[]): ArchiveFileInput[] =>
  [...new Set(holders.map((h) => h.file))].filter((f) => fs.existsSync(f)).map((file) => ({ name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) }))
