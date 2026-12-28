import type { ComponentDef } from './game/core'
import { MAX_MAP_VFX_EMITTERS, VfxEmitter, type MapVfxEmitterEntry } from './game/components/vfx/VfxEmitter'
import { mapObjects, objectCenter, type MapLayer, type ObjectLayerData } from './maps'

/** Collects up to `maxEmitters` looping `VfxEmitter` pieces from visible map objects (strictly bounded, zero circular imports). */
export function collectMapVfxEmitters(
  layers: MapLayer[],
  maxEmitters: number = MAX_MAP_VFX_EMITTERS
): MapVfxEmitterEntry[] {
  const out: MapVfxEmitterEntry[] = []
  for (const obj of mapObjects(layers)) {
    if (out.length >= maxEmitters) break
    if (!obj.visible) continue
    const comps: readonly ComponentDef[] = obj.comps ?? []
    if (!comps.length) continue
    let center: { x: number; y: number } | null = null
    for (let i = 0; i < comps.length; i++) {
      if (out.length >= maxEmitters) break
      const c = comps[i]
      if (c.type !== VfxEmitter.type) continue
      const p = (c.params ?? {}) as Record<string, unknown>
      const trigger = String(p.trigger || 'loop')
      if (trigger !== 'loop') continue
      const prefabId = String(p.vfxPrefabId || '').trim()
      if (!prefabId) continue
      const scale = typeof p.scale === 'number' && Number.isFinite(p.scale) ? Math.max(0.2, Math.min(4, p.scale)) : 1
      const intensity = typeof p.intensity === 'number' && Number.isFinite(p.intensity) ? Math.max(0.1, Math.min(2, p.intensity)) : 1
      if (!center) center = objectCenter(obj as ObjectLayerData, layers)
      out.push({
        key: `${obj.id}:${i}`,
        objectId: obj.id,
        prefabId,
        x: center.x,
        y: center.y,
        scale,
        intensity
      })
    }
  }
  return out
}
