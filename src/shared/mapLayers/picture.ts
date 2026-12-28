import type { PictureLayer } from '../maps'
import { num, size, str } from '../maps'
import type { Bounds } from '../shapes'

/** A picture layer's own fields, read back. */
export function cleanPicture(v: Record<string, unknown>): PictureLayer {
  return { image: str(v.image), size: size(v.size), scale: Math.max(0.01, num(v.scale, 1)), rotation: num(v.rotation, 0) % 360, ...(v.flip === true ? { flip: true } : {}) }
}

/** The box a picture takes up, from its offset, scaled and turned about its middle. */
export function pictureBounds(layer: PictureLayer): Bounds {
  const w = layer.size.w * layer.scale
  const h = layer.size.h * layer.scale
  const turn = (layer.rotation * Math.PI) / 180
  const rw = Math.abs(w * Math.cos(turn)) + Math.abs(h * Math.sin(turn))
  const rh = Math.abs(w * Math.sin(turn)) + Math.abs(h * Math.cos(turn))
  return { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh }
}
