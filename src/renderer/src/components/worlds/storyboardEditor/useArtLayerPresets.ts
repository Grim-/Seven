import { BUILTIN_ART_LAYER_PRESETS, type ArtLayerPreset, type StoryNodeData } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { useVaultLibrary } from '../../../lib/useVaultLibrary'

const ART_PRESET_LIBRARY = {
  noun: 'Art Preset',
  changed: 'artPresets.changed',
  builtins: BUILTIN_ART_LAYER_PRESETS,
  list: () => engine('artPresets.list', {}),
  save: (preset: ArtLayerPreset) => engine('artPresets.save', { preset }),
  remove: (id: string) => engine('artPresets.delete', { id })
} as const

/**
 * Loads vault-persisted Art Layer Presets (`paths.data/art-layer-presets/*.json`)
 * alongside built-in structural presets, reacting automatically to `artPresets.changed`.
 */
export function useArtLayerPresets() {
  const lib = useVaultLibrary<ArtLayerPreset>(ART_PRESET_LIBRARY)

  const saveFromNode = async (name: string, data: StoryNodeData, includeFx = true): Promise<ArtLayerPreset | null> => {
    const trimmed = name.trim()
    if (!trimmed) return null
    return lib.save({
      id: '',
      name: trimmed,
      ...(data.image ? { image: data.image } : {}),
      ...(data.overlayImage ? { overlayImage: data.overlayImage } : {}),
      ...(data.frameImage ? { frameImage: data.frameImage } : {}),
      ...(typeof data.letterbox === 'boolean' ? { letterbox: data.letterbox } : {}),
      ...(data.layout ? { layout: data.layout } : {}),
      ...(includeFx && data.effects?.length ? { effects: structuredClone(data.effects) } : {}),
      updatedAt: Date.now()
    })
  }

  const removePreset = (id: string, name: string): Promise<void> => lib.remove({ id, name })

  return { presets: lib.items, customPresets: lib.custom, saveFromNode, removePreset }
}

export function applyArtPresetToPatch(preset: ArtLayerPreset): Partial<StoryNodeData> {
  return {
    ...(preset.image !== undefined ? { image: preset.image } : {}),
    ...(preset.overlayImage !== undefined ? { overlayImage: preset.overlayImage } : {}),
    ...(preset.frameImage !== undefined ? { frameImage: preset.frameImage } : {}),
    ...(preset.letterbox !== undefined ? { letterbox: preset.letterbox } : {}),
    ...(preset.layout !== undefined ? { layout: preset.layout } : {}),
    ...(preset.effects !== undefined ? { effects: structuredClone(preset.effects) } : {})
  }
}
