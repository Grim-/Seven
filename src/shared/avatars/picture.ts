import type { Avatar } from './registry'
import { LEAN_SETTING, MEDIA_FRAMES_SETTING, MEDIA_SPEED_SETTING, MOTION_SETTING, SCAN_SETTING, TINT_SETTING } from './lookSettings'
import { registerAvatarRenderer } from './registry'

export const PICTURE_RENDERER = 'picture'

registerAvatarRenderer({
  id: PICTURE_RENDERER,
  label: 'Picture',
  description: 'A picture, GIF or video that breathes, leans toward the pointer and shifts colour with the mood.',
  settings: [
    { name: 'picture', label: 'Picture', type: 'picture', group: 'look', default: '' },
    MEDIA_FRAMES_SETTING,
    MEDIA_SPEED_SETTING,
    MOTION_SETTING,
    LEAN_SETTING,
    TINT_SETTING,
    SCAN_SETTING
  ],
  poseSettings: ['picture', 'frames', 'speed', 'motion', 'tint', 'scan'],
  stillAt: [],
  builtins: []
})

export function pictureAvatar(assetId: string): Avatar {
  return { id: `file:${assetId}`, name: 'Picture', description: '', renderer: PICTURE_RENDERER, settings: { picture: assetId, motion: 1, lean: 2, tint: 0.4, scan: 0 }, poses: { thinking: { scan: 0.45 }, tool: { scan: 0.45 } }, createdAt: 0, updatedAt: 0 }
}
