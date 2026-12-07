import { registerVisualEffect } from '../registry'

const IMPACT_EFFECTS = [
  {
    id: 'shake_light',
    label: 'Light Shake',
    description: 'Quick subtle tremor for footsteps, door slams, or parries.',
    defaultIntensity: 0.6,
    defaultDurationMs: 360,
    impactKind: 'shake_light' as const,
    swatchVar: '--color-accent'
  },
  {
    id: 'shake_heavy',
    label: 'Heavy Shake',
    description: 'Forceful screen quake for explosions, roars, or collapses.',
    defaultIntensity: 0.85,
    defaultDurationMs: 560,
    impactKind: 'shake_heavy' as const,
    swatchVar: '--color-warn'
  },
  {
    id: 'flash_white',
    label: 'Bright Flash',
    description: 'Crisp luminous burst for spells, portals, or sudden reveals.',
    defaultIntensity: 0.75,
    defaultDurationMs: 420,
    impactKind: 'flash_white' as const,
    swatchVar: '--color-ink'
  },
  {
    id: 'flash_red',
    label: 'Crimson Flash',
    description: 'Sharp blood-red strike flash for wounds, traps, or betrayal.',
    defaultIntensity: 0.75,
    defaultDurationMs: 420,
    impactKind: 'flash_red' as const,
    swatchVar: '--color-alert'
  },
  {
    id: 'lightning',
    label: 'Lightning Strike',
    description: 'Double-flicker storm flash cutting through the scene.',
    defaultIntensity: 0.85,
    defaultDurationMs: 620,
    impactKind: 'lightning' as const,
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'zoom_punch',
    label: 'Zoom Punch',
    description: 'Snappy camera punch-in emphasizing a dramatic line or blow.',
    defaultIntensity: 0.75,
    defaultDurationMs: 460,
    impactKind: 'zoom_punch' as const,
    swatchVar: '--color-tint-purple'
  },
  {
    id: 'chromatic_hit',
    label: 'Shockwave Hit',
    description: 'Split-spectrum edge jolt for psychic shocks or critical strikes.',
    defaultIntensity: 0.8,
    defaultDurationMs: 440,
    impactKind: 'chromatic_hit' as const,
    swatchVar: '--color-tint-amber'
  }
]

for (const e of IMPACT_EFFECTS) {
  registerVisualEffect({
    ...e,
    group: 'impact',
    mode: 'oneshot'
  })
}
