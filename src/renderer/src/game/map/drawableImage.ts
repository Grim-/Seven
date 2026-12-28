/** A loaded texture's source, when it is one a canvas can draw. */
export function drawableImage(source: unknown): CanvasImageSource | undefined {
  if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement || source instanceof ImageBitmap) return source
  if (typeof OffscreenCanvas !== 'undefined' && source instanceof OffscreenCanvas) return source
  return undefined
}
