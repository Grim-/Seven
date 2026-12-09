import { cleanArtLayerPreset, cleanDialogueStylePreset, type ArtLayerPreset, type DialogueStylePreset } from '@shared/game/storyboards'
import { cleanLightRig, type LightRig } from '@shared/visualEffects'
import { JsonDirStore } from '../util/jsonDirStore'

export const artPresets = new JsonDirStore<ArtLayerPreset>('art-layer-presets', cleanArtLayerPreset, 'art layer preset')

export const dialoguePresets = new JsonDirStore<DialogueStylePreset>('dialogue-presets', cleanDialogueStylePreset, 'dialogue style preset')

export const lightRigs = new JsonDirStore<LightRig>('light-rigs', cleanLightRig, 'light rig')
