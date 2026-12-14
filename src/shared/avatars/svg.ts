import { FRAMING_SETTING_NAMES, FRAMING_SPECS } from './framing'
import { BLINK_EVERY_SETTING, BLINK_FOR_SETTING, BREATHE_SETTING, FLICKER_SETTING, LEAN_SETTING, MEDIA_FRAMES_SETTING, MEDIA_SPEED_SETTING, MOTION_SETTING, MOTION_SPEED_SETTING, MOTION_STYLE_SETTING, PULSE_SETTING, SCAN_SETTING, TINT_SETTING } from './lookSettings'
import { registerAvatarRenderer } from './registry'

export const SVG_RENDERER = 'svg'

registerAvatarRenderer({
  id: SVG_RENDERER,
  label: 'SVG',
  description: 'An SVG picture for each pose that breathes, leans toward the pointer and shifts colour with the mood.',
  settings: [
    { name: 'picture', label: 'SVG', type: 'picture', group: 'look', default: '' },
    ...FRAMING_SPECS,
    { name: 'color', label: 'Colour', type: 'color', group: 'look', themed: true, default: 'accent' },
    { name: 'colorize', label: 'Colour strength', type: 'range', group: 'look', min: 0, max: 1, step: 0.05, default: 0 },
    TINT_SETTING,
    SCAN_SETTING,
    MEDIA_FRAMES_SETTING,
    MEDIA_SPEED_SETTING,
    { name: 'blinks', label: 'Idle glances', type: 'frames', group: 'glances', default: [] },
    BLINK_EVERY_SETTING,
    BLINK_FOR_SETTING,
    MOTION_STYLE_SETTING,
    MOTION_SETTING,
    MOTION_SPEED_SETTING,
    LEAN_SETTING,
    BREATHE_SETTING,
    PULSE_SETTING,
    FLICKER_SETTING
  ],
  poseSettings: ['picture', ...FRAMING_SETTING_NAMES, 'color', 'colorize', 'tint', 'scan', 'frames', 'speed', 'motionStyle', 'motion', 'motionSpeed', 'breathe', 'pulse', 'flicker'],
  stillAt: [],
  builtins: []
})
