import { registerVisualEffect } from '../registry'

/**
 * Pure data descriptors for continuous particle/atmosphere effects.
 * Zero rendering logic lives here — ParticleEffectHost.tsx is the sole swappable renderer adapter.
 */
const ATMOSPHERE_EFFECTS = [
  {
    id: 'rain',
    label: 'Steady Rain',
    description: 'Slanted rain streaking across the stage.',
    defaultIntensity: 0.65,
    vfxPrefabId: 'weather_rain',
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'storm',
    label: 'Thunderstorm',
    description: 'Driving rain, gale gusts, and periodic flashes.',
    defaultIntensity: 0.9,
    vfxPrefabId: 'weather_storm',
    swatchVar: '--color-tint-sky'
  },
  {
    id: 'snow',
    label: 'Falling Snow',
    description: 'Slow drifting snowflakes across the scene.',
    defaultIntensity: 0.75,
    vfxPrefabId: 'weather_snow',
    swatchVar: '--color-ink'
  },
  {
    id: 'fog',
    label: 'Creeping Fog',
    description: 'Low banks of pale mist drifting across the foreground.',
    defaultIntensity: 0.7,
    vfxPrefabId: 'weather_fog',
    swatchVar: '--color-dim'
  },
  {
    id: 'ash',
    label: 'Ember & Ash',
    description: 'Rising cinders and glowing ash carried on warm drafts.',
    defaultIntensity: 0.7,
    vfxPrefabId: 'weather_ash',
    swatchVar: '--color-tint-amber'
  },
  {
    id: 'petals',
    label: 'Drifting Petals',
    description: 'Blossom petals and golden motes on a gentle breeze.',
    defaultIntensity: 0.55,
    vfxPrefabId: 'weather_petals',
    swatchVar: '--color-accent'
  },
  {
    id: 'eclipse',
    label: 'Blood Eclipse',
    description: 'Rising crimson motes beneath an unnatural sky.',
    defaultIntensity: 0.85,
    vfxPrefabId: 'weather_eclipse',
    swatchVar: '--color-alert'
  }
]

for (const e of ATMOSPHERE_EFFECTS) {
  registerVisualEffect({
    ...e,
    group: 'atmosphere',
    mode: 'continuous'
  })
}
