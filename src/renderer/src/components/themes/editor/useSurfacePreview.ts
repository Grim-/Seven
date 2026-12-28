import { useEffect, useState } from 'react'
import { useEscapeLayer } from '../../../lib/escape'

function findTargetSurface(e: MouseEvent): string | null {
  const direct = e.target as Element | null
  if (!direct || direct.closest('[data-theme-studio], [data-seven-menu], [role="dialog"]')) return null
  const hit = direct.closest('[data-skin-surface]')?.getAttribute('data-skin-surface') ?? null
  if (hit && hit !== 'panel' && hit !== 'app') return hit
  const stack = document.elementsFromPoint(e.clientX, e.clientY)
  for (const el of stack) {
    if (el.closest('[data-theme-studio], [data-seven-menu], [role="dialog"]')) continue
    const s = el.getAttribute('data-skin-surface')
    if (s && s !== 'panel' && s !== 'app') return s
  }
  return hit
}

export function useSurfaceOutline(surface: string | null): void {
  useEffect(() => {
    if (!surface) return
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`[data-skin-surface="${CSS.escape(surface)}"]:not([data-theme-studio] *) { outline: 2px dashed var(--color-accent); outline-offset: 2px; }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet)
    }
  }, [surface])
}

/**
 * Persistent click-on-app inspection mode for the Theme Studio floating HUD.
 * Hover highlights any real app surface (ignoring `[data-theme-studio]` elements);
 * clicking selects that surface in-place without closing the studio.
 */
export function useSurfaceInspectMode(active: boolean, onPick: (surface: string) => void, onCancel: () => void): string | null {
  const [hovered, setHovered] = useState<string | null>(null)
  useEffect(() => {
    if (!active) {
      setHovered(null)
      return
    }
    const hoverSheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoverSheet]
    const move = (e: MouseEvent) => {
      const id = findTargetSurface(e)
      setHovered((prev) => (prev === id ? prev : id))
      hoverSheet.replaceSync(
        id ? `[data-skin-surface="${CSS.escape(id)}"]:not([data-theme-studio] *) { outline: 2px solid var(--color-accent) !important; outline-offset: 2px; cursor: crosshair !important; }` : ''
      )
    }
    const click = (e: MouseEvent) => {
      const id = findTargetSurface(e)
      if (!id) return
      e.preventDefault()
      e.stopPropagation()
      onPick(id)
    }
    window.addEventListener('mousemove', move, true)
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('click', click, true)
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== hoverSheet)
    }
  }, [active, onPick])
  useEscapeLayer(active, onCancel)
  return hovered
}

export function useSurfacePick(onPick: (surface: string) => void): { picking: boolean; hovered: string | null; pick: () => void } {
  const [picking, setPicking] = useState(false)
  const hovered = useSurfaceInspectMode(
    picking,
    (id) => {
      setPicking(false)
      onPick(id)
    },
    () => setPicking(false)
  )
  return { picking, hovered, pick: () => setPicking(true) }
}
