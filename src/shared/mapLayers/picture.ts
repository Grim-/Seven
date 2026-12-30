import type { PictureLayer } from '../maps'
import { num, size, str } from '../maps'
import type { Bounds } from '../shapes'

/** Multiplier applied to a picture's base `scale` at camera `zoom`, given its `zoomScale` (-1..1). */
export function pictureZoomFactor(zoomScale: number | undefined, zoom: number): number {
  if (!zoomScale || !Number.isFinite(zoom) || zoom <= 0) return 1
  const clamped = Math.max(-1, Math.min(1, zoomScale))
  return Math.max(0.1, Math.min(16, Math.pow(zoom, -clamped)))
}

/** A picture layer's own fields, read back. */
export function cleanPicture(v: Record<string, unknown>): PictureLayer {
  const rawZoomScale = typeof v.zoomScale === 'number' && Number.isFinite(v.zoomScale) ? Math.max(-1, Math.min(1, v.zoomScale)) : 0
  return {
    image: str(v.image),
    size: size(v.size),
    scale: Math.max(0.01, num(v.scale, 1)),
    rotation: num(v.rotation, 0) % 360,
    ...(v.flip === true ? { flip: true } : {}),
    ...(rawZoomScale !== 0 ? { zoomScale: Math.round(rawZoomScale * 100) / 100 } : {})
  }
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
