import type { PointerEvent } from 'react'

function follow(e: PointerEvent<HTMLElement>): void {
  const el = e.currentTarget
  const box = el.getBoundingClientRect()
  const x = (e.clientX - box.left) / Math.max(1, box.width)
  const y = (e.clientY - box.top) / Math.max(1, box.height)
  el.style.setProperty('--light-x', `${x * 100}%`)
  el.style.setProperty('--light-y', `${y * 100}%`)
  el.style.setProperty('--light-turn-x', String(1 - y * 2))
  el.style.setProperty('--light-turn-y', String(x * 2 - 1))
}

/** Moves a `.light` element's light (and tilt) to the pointer, straight on the element so nothing re-renders. */
export const pointerLight = { onPointerMove: follow }
