import { registerKeybinds } from '../../../../store/keybinds'

/** Held while wheeling or dragging on the canvas, resizes the brush. */
export const BRUSH_RESIZE_KEY = 'paint.resizeHold'
/** Held while wheeling or dragging on the canvas, scales what the brush places. */
export const BRUSH_SCALE_KEY = 'brush.scaleHold'
/** Opens the brush's palette at the pointer. */
export const BRUSH_PALETTE_KEY = 'brush.palette'

registerKeybinds([
  { id: BRUSH_RESIZE_KEY, group: 'canvas-tools', label: 'Hold to resize the brush', hint: 'While held, the wheel or a drag on the canvas makes the brush bigger or smaller.', defaultSpec: { code: 'ControlLeft', display: 'Ctrl' }, held: true },
  { id: BRUSH_SCALE_KEY, group: 'canvas-tools', label: 'Hold to scale what the brush places', hint: 'While held, the wheel or a drag on the canvas makes what the brush places bigger or smaller.', defaultSpec: { code: 'AltLeft', display: 'Alt' }, held: true },
  { id: BRUSH_PALETTE_KEY, group: 'canvas-tools', label: 'Brush palette', hint: 'Opens the brush’s palette at the pointer: what it paints with, and its settings.', defaultSpec: { code: 'Tab', display: 'Tab' } }
])
