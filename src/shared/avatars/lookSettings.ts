import type { SettingSpec } from '../settingSpec'

export const MOTION_SETTING: SettingSpec = { name: 'motion', label: 'Motion', type: 'range', group: 'motion', min: 0, max: 2, step: 0.1, default: 1 }
export const LEAN_SETTING: SettingSpec = { name: 'lean', label: 'Lean toward pointer', type: 'range', group: 'motion', min: 0, max: 8, step: 0.5, default: 2 }
export const TINT_SETTING: SettingSpec = { name: 'tint', label: 'Mood colour', type: 'range', group: 'look', min: 0, max: 1, step: 0.05, default: 0.4 }
export const SCAN_SETTING: SettingSpec = { name: 'scan', label: 'Scan line', type: 'range', group: 'look', min: 0, max: 1, step: 0.05, default: 0 }
export const MEDIA_FRAMES_SETTING: SettingSpec = { name: 'frames', label: 'Frame sequence', type: 'frames', group: 'frames', default: [], hint: 'Optional per-frame media or text captions cycled by frame time.' }
export const MEDIA_SPEED_SETTING: SettingSpec = { name: 'speed', label: 'Frame time (ms)', type: 'range', group: 'frames', min: 40, max: 2000, step: 10, default: 400, onlyWith: { setting: 'frames', atLeast: 2 } }
export const BLINK_EVERY_SETTING: SettingSpec = { name: 'blinkEvery', label: 'Glance every (s)', type: 'range', group: 'glances', min: 0, max: 20, step: 0.5, default: 4 }
export const BLINK_FOR_SETTING: SettingSpec = { name: 'blinkFor', label: 'Glance length (ms)', type: 'range', group: 'glances', min: 80, max: 3000, step: 20, default: 900 }
export const BREATHE_SETTING: SettingSpec = { name: 'breathe', label: 'Breathe', type: 'range', group: 'motion', min: 0, max: 0.08, step: 0.005, default: 0 }
export const PULSE_SETTING: SettingSpec = { name: 'pulse', label: 'Pulse', type: 'range', group: 'motion', min: 0, max: 6, step: 0.1, default: 0 }
export const FLICKER_SETTING: SettingSpec = { name: 'flicker', label: 'Flicker', type: 'range', group: 'motion', min: 0, max: 1, step: 0.05, default: 0 }
