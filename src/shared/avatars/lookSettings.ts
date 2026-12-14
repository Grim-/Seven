import type { SettingSpec } from '../settingSpec'

export const AVATAR_MOTION_STYLES = [
  { value: 'auto', label: 'Auto (mood)' },
  { value: 'none', label: 'None (still)' },
  { value: 'breathe', label: 'Breathe' },
  { value: 'float', label: 'Float' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'sway', label: 'Sway' },
  { value: 'tremble', label: 'Tremble' },
  { value: 'pulse', label: 'Pulse' }
] as const

export type AvatarMotionStyle = (typeof AVATAR_MOTION_STYLES)[number]['value']

export const MOTION_STYLE_SETTING: SettingSpec = {
  name: 'motionStyle',
  label: 'Motion style',
  type: 'choice',
  group: 'motion',
  options: [...AVATAR_MOTION_STYLES],
  default: 'auto'
}
export const MOTION_SETTING: SettingSpec = { name: 'motion', label: 'Motion strength', type: 'range', group: 'motion', min: 0, max: 1, step: 0.05, default: 0 }
export const MOTION_SPEED_SETTING: SettingSpec = { name: 'motionSpeed', label: 'Motion speed', type: 'range', group: 'motion', min: 0.1, max: 3, step: 0.05, default: 1 }
export const LEAN_SETTING: SettingSpec = { name: 'lean', label: 'Lean toward pointer', type: 'range', group: 'motion', min: 0, max: 8, step: 0.5, default: 0 }
export const TINT_SETTING: SettingSpec = { name: 'tint', label: 'Mood colour', type: 'range', group: 'look', min: 0, max: 1, step: 0.05, default: 0.5 }
export const SCAN_SETTING: SettingSpec = { name: 'scan', label: 'Scan line', type: 'range', group: 'look', min: 0, max: 1, step: 0.05, default: 0 }
export const MEDIA_FRAMES_SETTING: SettingSpec = { name: 'frames', label: 'Frame sequence', type: 'frames', group: 'frames', default: [], hint: 'Optional per-frame media or text captions cycled by frame time.' }
export const MEDIA_SPEED_SETTING: SettingSpec = { name: 'speed', label: 'Frame time (ms)', type: 'range', group: 'frames', min: 40, max: 2000, step: 10, default: 400, onlyWith: { setting: 'frames', atLeast: 2 } }
export const BLINK_EVERY_SETTING: SettingSpec = { name: 'blinkEvery', label: 'Glance every (s)', type: 'range', group: 'glances', min: 0, max: 20, step: 0.5, default: 4 }
export const BLINK_FOR_SETTING: SettingSpec = { name: 'blinkFor', label: 'Glance length (ms)', type: 'range', group: 'glances', min: 80, max: 3000, step: 20, default: 900 }
export const BREATHE_SETTING: SettingSpec = { name: 'breathe', label: 'Breathe', type: 'range', group: 'motion', min: 0, max: 0.08, step: 0.005, default: 0 }
export const PULSE_SETTING: SettingSpec = { name: 'pulse', label: 'Pulse', type: 'range', group: 'motion', min: 0, max: 6, step: 0.1, default: 0 }
export const FLICKER_SETTING: SettingSpec = { name: 'flicker', label: 'Flicker', type: 'range', group: 'motion', min: 0, max: 1, step: 0.05, default: 0 }
