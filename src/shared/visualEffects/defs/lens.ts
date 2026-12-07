import { registerVisualEffect } from '../registry'

const LENS_EFFECTS = [
  {
    id: 'vignette',
    label: 'Vignette',
    description: 'Deep cinematic edge shadow framing the focal action.',
    defaultIntensity: 0.65,
    lensKind: 'vignette' as const,
    swatchVar: '--color-dim'
  },
  {
    id: 'noir',
    label: 'Noir',
    description: 'High-contrast desaturated monochrome lens treatment.',
    defaultIntensity: 0.85,
    lensKind: 'noir' as const,
    swatchVar: '--color-ink'
  },
  {
    id: 'sepia',
    label: 'Sepia Memory',
    description: 'Warm archival tint for flashbacks, chronicles, and letters.',
    defaultIntensity: 0.7,
    lensKind: 'sepia' as const,
    swatchVar: '--color-tint-amber'
  },
  {
    id: 'dream_blur',
    label: 'Dream Haze',
    description: 'Soft diffused perimeter glow for visions, dreams, or magic.',
    defaultIntensity: 0.6,
    lensKind: 'dream_blur' as const,
    swatchVar: '--color-tint-purple'
  },
  {
    id: 'letterbox',
    label: 'Letterbox',
    description: 'Widescreen cinema bars across the top and bottom edges.',
    defaultIntensity: 0.75,
    lensKind: 'letterbox' as const,
    swatchVar: '--color-line'
  },
  {
    id: 'frost_edge',
    label: 'Frost Edge',
    description: 'Chilled crystalline rim along the screen perimeter.',
    defaultIntensity: 0.65,
    lensKind: 'frost_edge' as const,
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'crimson_edge',
    label: 'Crimson Edge',
    description: 'Pulsing peril rim framing moments of danger or injury.',
    defaultIntensity: 0.65,
    lensKind: 'crimson_edge' as const,
    swatchVar: '--color-alert'
  }
]

for (const e of LENS_EFFECTS) {
  registerVisualEffect({
    ...e,
    group: 'lens',
    mode: 'continuous'
  })
}
