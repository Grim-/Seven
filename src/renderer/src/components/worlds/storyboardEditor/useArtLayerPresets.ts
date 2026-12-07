import { useMemo } from 'react'
import { BUILTIN_ART_LAYER_PRESETS, type ArtLayerPreset, type StoryNodeData } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useLive } from '../../../lib/useLive'
import { toast } from '../../../store/toasts'

/**
 * Loads vault-persisted Art Layer Presets (`paths.data/art-layer-presets/*.json`)
 * alongside built-in structural presets, reacting automatically to `artPresets.changed`.
 */
export function useArtLayerPresets() {
  const custom =
    useLive<ArtLayerPreset[]>(
      () => engine('artPresets.list', {}).catch(() => []),
      'artPresets.changed',
      []
    ) ?? []

  const all = useMemo<ArtLayerPreset[]>(
    () => [...custom, ...BUILTIN_ART_LAYER_PRESETS],
    [custom]
  )

  const saveFromNode = async (name: string, data: StoryNodeData, includeFx = true): Promise<ArtLayerPreset | null> => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const preset: ArtLayerPreset = {
      id: '',
      name: trimmed,
      ...(data.image ? { image: data.image } : {}),
      ...(data.overlayImage ? { overlayImage: data.overlayImage } : {}),
      ...(data.frameImage ? { frameImage: data.frameImage } : {}),
      ...(typeof data.letterbox === 'boolean' ? { letterbox: data.letterbox } : {}),
      ...(data.layout ? { layout: data.layout } : {}),
      ...(includeFx && data.effects?.length ? { effects: structuredClone(data.effects) } : {}),
      updatedAt: Date.now()
    }
    try {
      const saved = await engine('artPresets.save', { preset })
      toast.success('Art Preset Saved', `Saved "${saved.name}" to vault`)
      return saved
    } catch (err) {
      failed('Could not save art layer preset')(err)
      return null
    }
  }

  const removePreset = async (id: string, name: string): Promise<void> => {
    try {
      await engine('artPresets.delete', { id })
      toast.info('Art Preset Deleted', `Removed "${name}"`)
    } catch (err) {
      failed('Could not delete art layer preset')(err)
    }
  }

  return { presets: all, customPresets: custom, saveFromNode, removePreset }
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
