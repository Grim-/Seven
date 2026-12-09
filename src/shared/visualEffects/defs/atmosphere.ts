import { registerVisualEffect } from '../registry'

/**
 * Continuous particle/atmosphere effects. Pure data: ParticleEffectHost draws each one from its VFX prefab.
 * Add an effect by adding an entry (and its prefab); nothing else needs to change.
 */
const ATMOSPHERE_EFFECTS = [
  {
    id: 'rain',
    label: 'Steady Rain',
    description: 'Slanted rain streaking across the stage.',
    icon: 'CloudRain',
    defaultIntensity: 0.65,
    vfxPrefabId: 'weather_rain',
    swatchVar: '--color-tint-cyan'
  },
  {
    id: 'storm',
    label: 'Thunderstorm',
    description: 'Driving rain, gale gusts, and periodic flashes.',
    icon: 'CloudLightning',
    defaultIntensity: 0.9,
    vfxPrefabId: 'weather_storm',
    swatchVar: '--color-tint-sky'
  },
  {
    id: 'snow',
    label: 'Falling Snow',
    description: 'Slow drifting snowflakes across the scene.',
    icon: 'Snowflake',
    defaultIntensity: 0.75,
    vfxPrefabId: 'weather_snow',
    swatchVar: '--color-ink'
  },
  {
    id: 'fog',
    label: 'Creeping Fog',
    description: 'Low banks of pale mist drifting across the foreground.',
    icon: 'CloudFog',
    defaultIntensity: 0.7,
    vfxPrefabId: 'weather_fog',
    swatchVar: '--color-dim'
  },
  {
    id: 'ash',
    label: 'Ember & Ash',
    description: 'Rising cinders and glowing ash carried on warm drafts.',
    icon: 'Flame',
    defaultIntensity: 0.7,
    vfxPrefabId: 'weather_ash',
    swatchVar: '--color-tint-amber'
  },
  {
    id: 'petals',
    label: 'Drifting Petals',
    description: 'Blossom petals and golden motes on a gentle breeze.',
    icon: 'Flower2',
    defaultIntensity: 0.55,
    vfxPrefabId: 'weather_petals',
    swatchVar: '--color-accent'
  },
  {
    id: 'eclipse',
    label: 'Blood Eclipse',
    description: 'Rising crimson motes beneath an unnatural sky.',
    icon: 'Moon',
    defaultIntensity: 0.85,
    vfxPrefabId: 'weather_eclipse',
    swatchVar: '--color-alert'
  }
]

for (const e of ATMOSPHERE_EFFECTS) {
  registerVisualEffect({ ...e, group: 'atmosphere', mode: 'continuous' })
}
