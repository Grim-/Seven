import { registerVisualEffect } from '../registry'
import type { VisualEffectParamDef } from '../types'

/**
 * Continuous lens / color-grade treatments. Each names the registered lens renderer that draws it
 * (`components/backdrop/effects/lens/`) and the tunables it exposes. A new look that an existing renderer
 * can draw (another edge color, a tighter vignette) is just a new entry here.
 */

const EDGE_PARAMS = (spread: number, rim: number): VisualEffectParamDef[] => [
  { key: 'spread', label: 'Clear Center', min: 10, max: 90, step: 1, default: spread, unit: '%', description: 'How much of the middle stays untouched.' },
  { key: 'rim', label: 'Rim Glow', min: 0, max: 160, step: 2, default: rim, unit: 'px', description: 'Inner glow along the screen edge.' }
]

const LENS_EFFECTS = [
  {
    id: 'vignette',
    label: 'Vignette',
    description: 'Deep cinematic edge shadow framing the focal action.',
    icon: 'Aperture',
    defaultIntensity: 0.65,
    renderer: 'vignette',
    params: [
      { key: 'spread', label: 'Clear Center', min: 5, max: 80, step: 1, default: 36, unit: '%' },
      { key: 'roundness', label: 'Shape Width', min: 50, max: 140, step: 1, default: 92, unit: '%' }
    ],
    swatchVar: '--color-dim'
  },
  {
    id: 'noir',
    label: 'Noir',
    description: 'High-contrast desaturated monochrome lens treatment.',
    icon: 'Eye',
    defaultIntensity: 0.85,
    renderer: 'grade',
    params: [
      { key: 'grayscale', label: 'Desaturate', min: 0, max: 100, step: 1, default: 100, unit: '%' },
      { key: 'contrast', label: 'Contrast', min: 50, max: 200, step: 1, default: 126, unit: '%' },
      { key: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, default: 0, unit: '%' },
      { key: 'tint', label: 'Tint', min: 0, max: 60, step: 1, default: 0, unit: '%' }
    ],
    swatchVar: '--color-ink'
  },
  {
    id: 'sepia',
    label: 'Sepia Memory',
    description: 'Warm archival tint for flashbacks, chronicles, and letters.',
    icon: 'ScrollText',
    defaultIntensity: 0.7,
    renderer: 'grade',
    params: [
      { key: 'grayscale', label: 'Desaturate', min: 0, max: 100, step: 1, default: 18, unit: '%' },
      { key: 'contrast', label: 'Contrast', min: 50, max: 200, step: 1, default: 100, unit: '%' },
      { key: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, default: 92, unit: '%' },
      { key: 'tint', label: 'Tint', min: 0, max: 60, step: 1, default: 14, unit: '%' }
    ],
    swatchVar: '--color-tint-amber'
  },
  {
    id: 'dream_blur',
    label: 'Dream Haze',
    description: 'Soft diffused perimeter glow for visions, dreams, or magic.',
    icon: 'Sparkles',
    defaultIntensity: 0.6,
    renderer: 'edge_blur',
    params: [
      { key: 'blurPx', label: 'Blur', min: 0, max: 24, step: 0.5, default: 5.5, unit: 'px' },
      { key: 'spread', label: 'Clear Center', min: 5, max: 90, step: 1, default: 38, unit: '%' },
      { key: 'glow', label: 'Glow', min: 0, max: 60, step: 1, default: 12, unit: '%' }
    ],
    swatchVar: '--color-tint-purple'
  },
  {
    id: 'letterbox',
    label: 'Letterbox',
    description: 'Widescreen cinema bars across the top and bottom edges.',
    icon: 'RectangleHorizontal',
    defaultIntensity: 0.75,
    renderer: 'letterbox',
    params: [{ key: 'barPct', label: 'Bar Height', min: 2, max: 25, step: 0.5, default: 9, unit: '%' }],
    swatchVar: '--color-line'
  },
  {
    id: 'frost_edge',
    label: 'Frost Edge',
    description: 'Chilled crystalline rim along the screen perimeter.',
    icon: 'Snowflake',
    defaultIntensity: 0.65,
    renderer: 'edge_glow',
    params: EDGE_PARAMS(52, 56),
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'crimson_edge',
    label: 'Crimson Edge',
    description: 'Peril rim framing moments of danger or injury.',
    icon: 'HeartCrack',
    defaultIntensity: 0.65,
    renderer: 'edge_glow',
    params: EDGE_PARAMS(50, 0),
    swatchVar: '--color-alert'
  }
]

for (const e of LENS_EFFECTS) {
  registerVisualEffect({ ...e, group: 'lens', mode: 'continuous' })
}
