import { notFound } from '@shared/errors'
import { outlineEdit } from '@shared/mapLayers'
import type { WorldMapUse } from '@shared/maps'
import { engine } from '../../lib/ipc'

/**
 * Changes one of a world's maps where only its outline changes (what is placed in its map layers, how the world uses
 * it), as stored now: no chunk is read or written. Returns the use as saved.
 */
export async function changeWorldMapOutline(world: string, map: string, edit: (use: WorldMapUse) => WorldMapUse): Promise<WorldMapUse> {
  const outline = await engine('worlds.mapOutline', { id: world, map })
  if (!outline) throw notFound(new Error(`This world has no map ${map}.`))
  const next = edit(outline.use)
  return (await engine('worlds.saveMapParts', { id: world, use: next, edit: outlineEdit({ map: outline.use.instance, layers: outline.layers }, next.instance) })).use
}
