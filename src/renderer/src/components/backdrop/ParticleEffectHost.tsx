import { useMemo } from 'react'
import { visualEffectDef, type VisualEffectInstance } from '@shared/visualEffects'
import { PixiVfxHost, type VfxLoopingSpec } from '../../vfx'

/**
 * Single GPU PixiJS v8 particle host for all active atmosphere & custom `vfx:<prefabId>` effects.
 * Renders every stacked particle/weather prefab through ONE shared WebGL Application per stage.
 */
export function ParticleEffectHost({ effects }: { effects: readonly VisualEffectInstance[] }) {
  const looping = useMemo<VfxLoopingSpec[]>(() => {
    const out: VfxLoopingSpec[] = []
    for (const inst of effects) {
      if (inst.id.startsWith('vfx:')) {
        const prefabId = inst.id.slice(4).trim()
        if (prefabId) {
          out.push({
            key: inst.id,
            prefabId,
            intensity: inst.intensity ?? 1
          })
        }
        continue
      }
      const def = visualEffectDef(inst.id)
      if (!def?.vfxPrefabId) continue
      out.push({
        key: def.id,
        prefabId: def.vfxPrefabId,
        intensity: inst.intensity ?? def.defaultIntensity
      })
    }
    return out
  }, [effects])

  if (!looping.length) return null

  return <PixiVfxHost looping={looping} />
}
