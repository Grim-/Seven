import type { ReactNode } from 'react'
import { Crosshair, Map as MapIcon, Maximize2, Minus, Plus, Users } from 'lucide-react'
import type { Point } from '@shared/shapes'
import type { MenuItem } from '../../ui'
import { keybindLabel, type KeyAction } from '../../../store/keybinds'
import type { MapCamera } from './MapCamera'
import { MAP_FIT_KEY, MAP_FOCUS_ME_KEY, MAP_FOCUS_PARTY_KEY, MAP_KEY_STATE, MAP_MINIMAP_KEY, MAP_PAN_KEYS, MAP_ZOOM_IN_KEYS, MAP_ZOOM_OUT_KEY } from './mapKeys'

const ZOOM_STEP = 1.25
/** How much of the frame one press of a pan key moves. */
const PAN_PART = 0.15

/** What the camera can be sent to on the map layer shown: where the reader stands, and where the party stands. */
export interface CameraTargets {
  me: Point | null
  party: readonly Point[]
}

/** The minimap's switch. */
export interface MinimapSwitch {
  shown: boolean
  toggle: () => void
}

/** One thing the world map's camera does: a button and menu item, on its keys (held keys repeat when `repeats`). */
interface CameraAction {
  label: string
  icon: ReactNode
  keys: readonly string[]
  run: () => void
  can: boolean
  repeats?: boolean
}

const focusParty = (camera: MapCamera, party: readonly Point[]) => {
  if (party.length === 1) return camera.lookAt(party[0])
  const xs = party.map((p) => p.x)
  const ys = party.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  camera.lookAtBox({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y })
}

function cameraActions(camera: MapCamera, targets: CameraTargets, minimap: MinimapSwitch): CameraAction[] {
  const { me, party } = targets
  return [
    { label: 'Zoom in', icon: <Plus />, keys: MAP_ZOOM_IN_KEYS, run: () => camera.zoomBy(ZOOM_STEP, true), can: true, repeats: true },
    { label: 'Zoom out', icon: <Minus />, keys: [MAP_ZOOM_OUT_KEY], run: () => camera.zoomBy(1 / ZOOM_STEP, true), can: true, repeats: true },
    { label: 'Fit the map', icon: <Maximize2 />, keys: [MAP_FIT_KEY], run: () => camera.fit(), can: true },
    { label: 'Focus me', icon: <Crosshair />, keys: [MAP_FOCUS_ME_KEY], run: () => me && camera.lookAt(me), can: Boolean(me) },
    { label: 'Focus the party', icon: <Users />, keys: [MAP_FOCUS_PARTY_KEY], run: () => focusParty(camera, party), can: party.length > 0 },
    { label: minimap.shown ? 'Hide the minimap' : 'Show the minimap', icon: <MapIcon />, keys: [MAP_MINIMAP_KEY], run: minimap.toggle, can: true }
  ]
}

/** The world map's camera as one list: its buttons, and its part of the map's right-click menu. */
export function cameraItems(camera: MapCamera, targets: CameraTargets, minimap: MinimapSwitch): MenuItem[] {
  return cameraActions(camera, targets, minimap).map((a) => ({ label: a.label, icon: a.icon, hint: keybindLabel(a.keys[0]), disabled: !a.can, onSelect: a.run }))
}

/** The same camera on the map's keys, with the pan keys, in `MAP_KEY_STATE`, taking the key from Play's while it is on (a key with nothing to do is left to Play). */
export function cameraKeys(camera: MapCamera, targets: CameraTargets, minimap: MinimapSwitch): KeyAction[] {
  const pan = (dx: number, dy: number) => () => {
    const f = camera.frame
    if (f) camera.panBy(dx * f.w * PAN_PART, dy * f.h * PAN_PART)
  }
  const pans: CameraAction[] = [
    { label: 'Look up', icon: null, keys: MAP_PAN_KEYS.up, run: pan(0, -1), can: true, repeats: true },
    { label: 'Look down', icon: null, keys: MAP_PAN_KEYS.down, run: pan(0, 1), can: true, repeats: true },
    { label: 'Look left', icon: null, keys: MAP_PAN_KEYS.left, run: pan(-1, 0), can: true, repeats: true },
    { label: 'Look right', icon: null, keys: MAP_PAN_KEYS.right, run: pan(1, 0), can: true, repeats: true }
  ]
  return [...pans, ...cameraActions(camera, targets, minimap)].flatMap((a) =>
    a.keys.map((id): KeyAction => ({ id, state: MAP_KEY_STATE, overridesAny: true, once: !a.repeats, when: () => a.can, run: a.run }))
  )
}
