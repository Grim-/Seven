import { registerVisualEffect } from '../registry'

/**
 * One-shot impact cues. Each names the registered impact runner that plays it
 * (`components/backdrop/effects/impact/`) and the tunables it exposes; runners shared by several
 * effects (shake, flash) differ only by these defaults and the swatch color.
 */
const IMPACT_EFFECTS = [
  {
    id: 'shake_light',
    label: 'Light Shake',
    description: 'Quick subtle tremor for footsteps, door slams, or parries.',
    icon: 'Activity',
    defaultIntensity: 0.6,
    defaultDurationMs: 360,
    renderer: 'shake',
    params: [
      { key: 'amplitudePx', label: 'Distance', min: 1, max: 60, step: 1, default: 5, unit: 'px' },
      { key: 'rotateDeg', label: 'Twist', min: 0, max: 8, step: 0.1, default: 0, unit: '°' },
      { key: 'wobbles', label: 'Wobbles', min: 1, max: 12, step: 1, default: 3 }
    ],
    swatchVar: '--color-accent'
  },
  {
    id: 'shake_heavy',
    label: 'Heavy Shake',
    description: 'Forceful screen quake for explosions, roars, or collapses.',
    icon: 'Activity',
    defaultIntensity: 0.85,
    defaultDurationMs: 560,
    renderer: 'shake',
    params: [
      { key: 'amplitudePx', label: 'Distance', min: 1, max: 60, step: 1, default: 13, unit: 'px' },
      { key: 'rotateDeg', label: 'Twist', min: 0, max: 8, step: 0.1, default: 1.4, unit: '°' },
      { key: 'wobbles', label: 'Wobbles', min: 1, max: 12, step: 1, default: 4 }
    ],
    swatchVar: '--color-warn'
  },
  {
    id: 'flash_white',
    label: 'Bright Flash',
    description: 'Crisp luminous burst for spells, portals, or sudden reveals.',
    icon: 'Zap',
    defaultIntensity: 0.75,
    defaultDurationMs: 420,
    renderer: 'flash',
    params: [
      { key: 'core', label: 'Center Fill', min: 0, max: 100, step: 1, default: 100, unit: '%' },
      { key: 'attack', label: 'Peak At', min: 2, max: 80, step: 1, default: 14, unit: '%' }
    ],
    swatchVar: '--color-ink'
  },
  {
    id: 'flash_red',
    label: 'Crimson Flash',
    description: 'Sharp blood-red strike flash for wounds, traps, or betrayal.',
    icon: 'Zap',
    defaultIntensity: 0.75,
    defaultDurationMs: 420,
    renderer: 'flash',
    params: [
      { key: 'core', label: 'Center Fill', min: 0, max: 100, step: 1, default: 55, unit: '%' },
      { key: 'attack', label: 'Peak At', min: 2, max: 80, step: 1, default: 16, unit: '%' }
    ],
    swatchVar: '--color-alert'
  },
  {
    id: 'lightning',
    label: 'Lightning Strike',
    description: 'Flickering storm flash cutting through the scene.',
    icon: 'CloudLightning',
    defaultIntensity: 0.85,
    defaultDurationMs: 620,
    renderer: 'lightning',
    params: [
      { key: 'flickers', label: 'Flickers', min: 1, max: 6, step: 1, default: 2 },
      { key: 'originY', label: 'Strike From', min: 0, max: 100, step: 1, default: 15, unit: '%' }
    ],
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'zoom_punch',
    label: 'Zoom Punch',
    description: 'Snappy camera punch-in emphasizing a dramatic line or blow.',
    icon: 'ZoomIn',
    defaultIntensity: 0.75,
    defaultDurationMs: 460,
    renderer: 'zoom_punch',
    params: [
      { key: 'zoomPct', label: 'Punch', min: 1, max: 40, step: 0.5, default: 9, unit: '%' },
      { key: 'attack', label: 'Peak At', min: 5, max: 80, step: 1, default: 24, unit: '%' }
    ],
    swatchVar: '--color-tint-purple'
  },
  {
    id: 'chromatic_hit',
    label: 'Shockwave Hit',
    description: 'Split-spectrum edge jolt for psychic shocks or critical strikes.',
    icon: 'Radiation',
    defaultIntensity: 0.8,
    defaultDurationMs: 440,
    renderer: 'chromatic',
    params: [
      { key: 'splitPx', label: 'Jolt', min: 0, max: 40, step: 1, default: 7, unit: 'px' },
      { key: 'band', label: 'Edge Band', min: 5, max: 50, step: 1, default: 24, unit: '%' }
    ],
    swatchVar: '--color-tint-amber'
  }
]

for (const e of IMPACT_EFFECTS) {
  registerVisualEffect({ ...e, group: 'impact', mode: 'oneshot' })
}
