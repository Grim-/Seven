import { Rectangle, Texture } from 'pixi.js'

export function squareCrop(texture: Texture): Texture {
  const w = texture.width
  const h = texture.height
  if (w <= 0 || h <= 0) return Texture.EMPTY
  const side = Math.min(w, h)
  return new Texture({ source: texture.source, frame: new Rectangle((w - side) / 2, (h - side) / 2, side, side) })
}

/**
 * Renders a square-cropped, circularly masked VTT portrait into its own offscreen canvas Texture.
 * Eliminates PixiJS v8 live Graphics stencil masks (which break WebGL batching and cause top-left
 * corner stretch glitches under dynamic `scale(1/zoom)` + `cullable` containers).
 */
export function circularPortraitTexture(texture: Texture, size = 128): Texture {
  const w = texture.width
  const h = texture.height
  const res = texture.source?.resource as CanvasImageSource | undefined
  if (!res || w <= 0 || h <= 0 || typeof document === 'undefined') return squareCrop(texture)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return squareCrop(texture)
  const frame = texture.frame
  const side = Math.min(frame.width || w, frame.height || h)
  // Bias crop slightly upward (25% from top) so character faces stay centered in VTT medallions.
  const sx = (frame.x || 0) + ((frame.width || w) - side) / 2
  const sy = (frame.y || 0) + ((frame.height || h) - side) * 0.22
  ctx.save()
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(res, sx, sy, side, side, 0, 0, size, size)
  ctx.restore()
  return Texture.from(canvas)
}
