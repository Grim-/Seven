import { useEffect, useRef, useState } from 'react'
import { keySpec, matchesKeybind, registerKeybinds } from '../store/keybinds'

interface Layer {
  run: () => void
}

const layers: Layer[] = []
let listening = false

/** Closes the top layer (a menu, a dialog, a gesture), or leaves the text field the cursor is in. */
const CLOSE_KEY = 'app.close'
registerKeybinds([{ id: CLOSE_KEY, group: 'app', label: 'Close or step back', hint: 'Closes what is on top (a menu, a dialog, a drawing), or leaves a text field.', defaultSpec: keySpec('Escape') }])

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented || !matchesKeybind(CLOSE_KEY, e)) return
  const active = document.activeElement as HTMLElement | null
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
    e.preventDefault()
    active.blur()
    return
  }
  const top = layers[layers.length - 1]
  if (!top) return
  e.preventDefault()
  top.run()
}

/** Puts a layer on top until the returned function takes it away; `useEscapeLayer` for a component's layers. */
export function pushEscapeLayer(run: () => void): () => void {
  if (!listening) {
    window.addEventListener('keydown', onKey)
    listening = true
  }
  const layer: Layer = { run }
  layers.push(layer)
  return () => {
    const at = layers.indexOf(layer)
    if (at >= 0) layers.splice(at, 1)
  }
}

export function useEscapeLayer(active: boolean, onEscape: () => void): number {
  const handler = useRef(onEscape)
  handler.current = onEscape
  const [depth, setDepth] = useState(0)
  useEffect(() => {
    if (!active) return
    const remove = pushEscapeLayer(() => handler.current())
    setDepth(layers.length)
    return remove
  }, [active])
  return depth
}
