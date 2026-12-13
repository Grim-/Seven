import './defs/atmosphere'
import './defs/lighting'
import './defs/lens'
import './defs/impact'

export {
  cleanVisualEffects,
  VISUAL_EFFECT_GROUPS,
  type VisualEffectDef,
  type VisualEffectGroup,
  type VisualEffectGroupInfo,
  type VisualEffectInstance,
  type VisualEffectMode,
  type VisualEffectParamDef
} from './types'

export {
  registerVisualEffectSource,
  sourcedEffectId,
  visualEffectOwnerOf,
  visualEffectSourceOf,
  visualEffectSourcesInGroup,
  type VisualEffectSource
} from './sources'

export {
  BUILTIN_LIGHT_RIGS,
  cleanLightRig,
  isBuiltinLightId,
  LIGHT_RIG_TONES,
  lightRigToneVar,
  lightRigColor,
  type LightRig,
  type LightRigTone
} from './lightRigs'

export {
  effectParam,
  moodPresetToEffectId,
  registerVisualEffect,
  resolveActiveEffects,
  visualEffectDef,
  visualEffectDefs,
  visualEffectGroupOf,
  visualEffectsByGroup
} from './registry'
