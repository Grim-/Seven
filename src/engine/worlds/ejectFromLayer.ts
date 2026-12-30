import { notFound } from '@shared/errors'
import { boundsCenter } from '@shared/shapes'
import { standOn, type MapData, type MapLayerData, type MapSpot } from '@shared/maps'
import { areaBounds } from '@shared/mapLayers/area'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { saves } from './saves'
import { WorldError, worlds } from './store'

/** Picks the safe arrival spot on a surviving map layer (default spawn point, first spawn point, else center). */
function safeSpotOnLayer(map: MapData, layer: MapLayerData): MapSpot {
  const sp = (layer.spawnPoints ?? []).find((p) => p.isDefault) ?? (layer.spawnPoints ?? [])[0]
  return { layer: layer.id, at: sp ? sp.at : boundsCenter(areaBounds(layer.area, map.tile)) }
}

/**
 * Safely ejects every player character, party member, and standing actor off `layerId` on `mapId`
 * across all saves of `worldId`, placing them on the map's surviving main map layer (or the world's
 * main map if no other layer remains on `mapId`). Called by editors before deleting a map layer.
 */
export function ejectFromMapLayer(
  worldId: string,
  mapId: string,
  layerId: string
): { ejected: number; targetMap: string; targetLayer: string; targetMapName: string } {
  if (!worlds.exists(worldId)) throw notFound(new WorldError(`World "${worldId}" does not exist.`))
  const uses = worlds.outlineUses(worldId)
  const currentUse = uses.find((u) => u.map === mapId)
  if (!currentUse?.instance) throw notFound(new WorldError(`Map "${mapId}" is not in world "${worldId}".`))

  const remainingLayers = mapSpaces(currentUse.instance).filter((s) => s.id !== layerId)
  let targetMapId = mapId
  let targetMapName = currentUse.instance.name
  let targetSpot: MapSpot | null = null

  if (remainingLayers.length > 0) {
    targetSpot = safeSpotOnLayer(currentUse.instance, remainingLayers[0])
  } else {
    const main = worlds.mainMap(worldId)
    const others = uses.filter((u) => u.map !== mapId && u.instance && mapSpaces(u.instance).length > 0)
    const fallbackUse = others.find((u) => u.map === main) ?? others[0]
    if (!fallbackUse?.instance) throw new WorldError('Cannot delete the only map layer when no other map exists to eject characters to.')
    targetMapId = fallbackUse.map
    targetMapName = fallbackUse.instance.name
    targetSpot = safeSpotOnLayer(fallbackUse.instance, mapSpaces(fallbackUse.instance)[0])
  }

  let ejected = 0
  for (const meta of saves.list(worldId)) {
    const save = saves.read(meta.id)
    if (!save) continue
    let changed = false
    let nextStand = save.stand
    const onMap = save.stand[mapId]
    if (onMap) {
      let idx = 0
      for (const [actorId, standing] of Object.entries(onMap)) {
        if (standing.layer !== layerId) continue
        const offsetSpot: MapSpot = {
          layer: targetSpot.layer,
          at: { x: Math.round(targetSpot.at.x) + idx * 24, y: Math.round(targetSpot.at.y) }
        }
        nextStand = standOn(nextStand, actorId, targetMapId, offsetSpot)
        idx++
        ejected++
        changed = true
      }
    }

    let nextCameFrom = save.cameFrom
    if (save.cameFrom) {
      const cleaned: typeof save.cameFrom = {}
      let cfChanged = false
      for (const [actorId, steps] of Object.entries(save.cameFrom)) {
        const kept = steps.filter((step) => !(step.map === mapId && step.layer === layerId))
        if (kept.length !== steps.length) cfChanged = true
        if (kept.length) cleaned[actorId] = kept
      }
      if (cfChanged) {
        nextCameFrom = Object.keys(cleaned).length ? cleaned : undefined
        changed = true
      }
    }

    let nextMapLayers = save.mapLayers
    if (save.mapLayers?.[mapId]?.[layerId]) {
      const { [layerId]: _gone, ...restLayers } = save.mapLayers[mapId]
      nextMapLayers = { ...save.mapLayers, [mapId]: restLayers }
      changed = true
    }

    if (changed) {
      saves.write({
        ...save,
        stand: nextStand,
        ...(nextCameFrom ? { cameFrom: nextCameFrom } : { cameFrom: undefined }),
        ...(nextMapLayers ? { mapLayers: nextMapLayers } : {})
      })
    }
  }

  return { ejected, targetMap: targetMapId, targetLayer: targetSpot.layer, targetMapName }
}
