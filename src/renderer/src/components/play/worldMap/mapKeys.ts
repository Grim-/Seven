import { keySpec, registerKeybindGroup, registerKeybinds, type KeybindSpec } from '../../../store/keybinds'

/** The world map's keys work while the pointer is over the map or it fills the screen, ahead of Play's. */
export const MAP_KEY_STATE = 'worldMap:over'

export const MAP_PAN_KEYS = {
  up: ['worldMap.pan.up', 'worldMap.pan.up2'],
  down: ['worldMap.pan.down', 'worldMap.pan.down2'],
  left: ['worldMap.pan.left', 'worldMap.pan.left2'],
  right: ['worldMap.pan.right', 'worldMap.pan.right2']
} as const
export const MAP_ZOOM_IN_KEYS = ['worldMap.zoomIn', 'worldMap.zoomIn2'] as const
export const MAP_ZOOM_OUT_KEY = 'worldMap.zoomOut'
export const MAP_FIT_KEY = 'worldMap.fit'
export const MAP_FOCUS_ME_KEY = 'worldMap.focusMe'
export const MAP_FOCUS_PARTY_KEY = 'worldMap.focusParty'
export const MAP_MINIMAP_KEY = 'worldMap.minimap'

registerKeybindGroup({ id: 'worldMap', title: 'World map', order: 56 })

const key = (id: string, label: string, hint: string, defaultSpec: KeybindSpec) => ({ id, group: 'worldMap', label, hint, defaultSpec })

registerKeybinds([
  key(MAP_PAN_KEYS.up[0], 'Look up', 'Pans the world map up.', keySpec('ArrowUp')),
  key(MAP_PAN_KEYS.up[1], 'Look up (second key)', 'Also pans the world map up.', keySpec('W')),
  key(MAP_PAN_KEYS.down[0], 'Look down', 'Pans the world map down.', keySpec('ArrowDown')),
  key(MAP_PAN_KEYS.down[1], 'Look down (second key)', 'Also pans the world map down.', keySpec('S')),
  key(MAP_PAN_KEYS.left[0], 'Look left', 'Pans the world map left.', keySpec('ArrowLeft')),
  key(MAP_PAN_KEYS.left[1], 'Look left (second key)', 'Also pans the world map left.', keySpec('A')),
  key(MAP_PAN_KEYS.right[0], 'Look right', 'Pans the world map right.', keySpec('ArrowRight')),
  key(MAP_PAN_KEYS.right[1], 'Look right (second key)', 'Also pans the world map right.', keySpec('D')),
  key(MAP_ZOOM_IN_KEYS[0], 'Zoom in', 'Zooms the world map in.', { code: 'Equal', shift: true, display: '+' }),
  key(MAP_ZOOM_IN_KEYS[1], 'Zoom in (second key)', 'Also zooms the world map in.', { code: 'Equal', display: '=' }),
  key(MAP_ZOOM_OUT_KEY, 'Zoom out', 'Zooms the world map out.', { code: 'Minus', display: '-' }),
  key(MAP_FIT_KEY, 'Fit the map', 'Shows the whole map layer.', keySpec('F')),
  key(MAP_FOCUS_ME_KEY, 'Focus me', 'Moves the world map to where you stand.', keySpec('Space')),
  key(MAP_FOCUS_PARTY_KEY, 'Focus the party', 'Moves the world map to show the whole party.', keySpec('Home')),
  key(MAP_MINIMAP_KEY, 'Minimap', 'Shows or hides the world map’s minimap.', keySpec('O'))
])
