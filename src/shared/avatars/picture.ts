import type { Avatar } from './registry'
import { FRAMING_SETTING_NAMES, FRAMING_SPECS } from './framing'
import { LEAN_SETTING, MEDIA_FRAMES_SETTING, MEDIA_SPEED_SETTING, MOTION_SETTING, MOTION_SPEED_SETTING, MOTION_STYLE_SETTING, SCAN_SETTING, TINT_SETTING } from './lookSettings'
import { registerAvatarRenderer } from './registry'

export const PICTURE_RENDERER = 'picture'

registerAvatarRenderer({
  id: PICTURE_RENDERER,
  label: 'Picture',
  description: 'A picture, GIF or video that breathes, leans toward the pointer and shifts colour with the mood.',
  settings: [
    { name: 'picture', label: 'Picture', type: 'picture', group: 'look', default: '' },
    ...FRAMING_SPECS,
    MEDIA_FRAMES_SETTING,
    MEDIA_SPEED_SETTING,
    MOTION_STYLE_SETTING,
    MOTION_SETTING,
    MOTION_SPEED_SETTING,
    LEAN_SETTING,
    TINT_SETTING,
    SCAN_SETTING
  ],
  poseSettings: ['picture', ...FRAMING_SETTING_NAMES, 'frames', 'speed', 'motionStyle', 'motion', 'motionSpeed', 'tint', 'scan'],
  stillAt: [],
  builtins: []
})

export function pictureAvatar(assetId: string): Avatar {
  return { id: `file:${assetId}`, name: 'Picture', description: '', renderer: PICTURE_RENDERER, settings: { picture: assetId, motion: 0, lean: 0, tint: 0.5, scan: 0 }, poses: {}, createdAt: 0, updatedAt: 0 }
}
