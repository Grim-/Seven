import { sourcedEffectId } from '@shared/visualEffects'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../../store/vfxPrefabs'
import { VfxPicker } from '../../vfx/VfxPicker'
import { registerEffectSourceView, type EffectSourcePickerProps } from '../effectSources'

function VfxPrefabPickerSection({ activeIds, onAdd }: EffectSourcePickerProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/35 pt-2">
      <span className="font-label text-[9px] font-bold caps-8 text-accent-soft">Add GPU VFX Prefab</span>
      <VfxPicker
        value=""
        placeholder="Add custom particle prefab…"
        onChange={(prefabId) => {
          if (!prefabId) return
          const id = sourcedEffectId('vfx', prefabId)
          if (!activeIds.has(id)) onAdd({ id, intensity: 1 })
        }}
        className="min-w-[220px] flex-1 max-w-sm"
      />
    </div>
  )
}

registerEffectSourceView({
  prefix: 'vfx',
  icon: 'Sparkles',
  label: (key) => {
    ensureVfxPrefabStoreLoaded()
    return useVfxPrefabStore.getState().resolve(key)?.name ?? key
  },
  defaultIntensity: () => 1,
  PickerSection: VfxPrefabPickerSection
})
