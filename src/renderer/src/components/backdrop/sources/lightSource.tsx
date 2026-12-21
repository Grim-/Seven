import { ensureLightRigStoreLoaded, useLightRigStore } from '../../../store/lightRigs'
import { registerEffectSourceView } from '../effectSources'
import { LightRigGlowById } from '../lightRigs/LightRigGlow'
import { LightRigPickerSection } from '../lightRigs/LightRigPickerSection'

registerEffectSourceView({
  prefix: 'light',
  icon: 'Lamp',
  label: (key) => {
    ensureLightRigStoreLoaded()
    return useLightRigStore.getState().resolve(key)?.name ?? key
  },
  defaultIntensity: (key) => {
    ensureLightRigStoreLoaded()
    return useLightRigStore.getState().resolve(key)?.intensity ?? 0.4
  },
  renderLight: (key, intensity) => <LightRigGlowById key={key} id={key} intensity={intensity} />,
  PickerSection: LightRigPickerSection,
  ownsGroupTiles: true
})
