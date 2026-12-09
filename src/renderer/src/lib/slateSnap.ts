/** Where a dragged slate can snap: halves, quarters, or the whole surface. */
export type SlateSnapZone = 'left' | 'right' | 'top-left' | 'bottom-left' | 'top-right' | 'bottom-right' | 'full'

export interface SnapGeometry {
  x: number
  y: number
  w: number
  h: number
  label: string
}

const MIN_W = 92
const MIN_H = 110
const PAD = 8

/** The rectangle a zone fills inside a surface of the given size (surface-local pixels). */
export function computeSnapRect(zone: SlateSnapZone, usable: { w: number; h: number }): SnapGeometry {
  const fullW = Math.max(MIN_W, usable.w - PAD * 2)
  const fullH = Math.max(MIN_H, usable.h - PAD * 2)
  const halfW = Math.max(MIN_W, Math.floor((usable.w - PAD * 3) / 2))
  const rightX = PAD * 2 + halfW
  const rightW = Math.max(MIN_W, usable.w - rightX - PAD)
  const halfH = Math.max(MIN_H, Math.floor((usable.h - PAD * 3) / 2))
  const bottomY = PAD * 2 + halfH
  const bottomH = Math.max(MIN_H, usable.h - bottomY - PAD)

  const table: Record<SlateSnapZone, SnapGeometry> = {
    left: { x: PAD, y: PAD, w: halfW, h: fullH, label: 'LEFT HALF' },
    right: { x: rightX, y: PAD, w: rightW, h: fullH, label: 'RIGHT HALF' },
    'top-left': { x: PAD, y: PAD, w: halfW, h: halfH, label: 'TOP-LEFT' },
    'bottom-left': { x: PAD, y: bottomY, w: halfW, h: bottomH, label: 'BOTTOM-LEFT' },
    'top-right': { x: rightX, y: PAD, w: rightW, h: halfH, label: 'TOP-RIGHT' },
    'bottom-right': { x: rightX, y: bottomY, w: rightW, h: bottomH, label: 'BOTTOM-RIGHT' },
    full: { x: PAD, y: PAD, w: fullW, h: fullH, label: 'FULL SURFACE' }
  }
  return table[zone]
}

export const SNAP_ZONES_MENU: { zone: SlateSnapZone; label: string }[] = [
  { zone: 'left', label: 'Left half' },
  { zone: 'right', label: 'Right half' },
  { zone: 'top-left', label: 'Top-left quarter' },
  { zone: 'bottom-left', label: 'Bottom-left quarter' },
  { zone: 'top-right', label: 'Top-right quarter' },
  { zone: 'bottom-right', label: 'Bottom-right quarter' },
  { zone: 'full', label: 'Full surface' }
]

/** Which zone the pointer is in while dragging (surface-local pixels): the edges, corners and top strip. */
export function detectSnapZone(localX: number, localY: number, usable: { w: number; h: number }): SlateSnapZone | null {
  const edge = 28
  const corner = Math.min(136, Math.max(64, usable.h * 0.24))
  if (localX <= edge) {
    if (localY <= corner) return 'top-left'
    if (localY >= usable.h - corner) return 'bottom-left'
    return 'left'
  }
  if (localX >= usable.w - edge) {
    if (localY <= corner) return 'top-right'
    if (localY >= usable.h - corner) return 'bottom-right'
    return 'right'
  }
  if (localY <= 18 && localX > edge && localX < usable.w - edge) {
    return 'full'
  }
  return null
}
