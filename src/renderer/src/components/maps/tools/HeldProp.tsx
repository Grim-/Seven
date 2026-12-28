import { objectLayerFrom, type ObjectTemplate } from '@shared/game/mapObjects'
import { PictureBox } from '../layers/PictureBox'

const AT_POINTER = { x: 0, y: 0 }

/** A prop held by a placing tool: drawn exactly as it will be placed (size, scale, turn), for the pointer to carry. */
export function HeldProp({ prop, scale = 1, rotation = 0, flip = false }: { prop: ObjectTemplate; scale?: number; rotation?: number; flip?: boolean }) {
  return <PictureBox layer={{ ...objectLayerFrom(prop, AT_POINTER), scale, rotation, ...(flip ? { flip } : {}) }} editing={false} selected={false} hit={false} />
}
