import { useEffect, useState } from 'react'

export function useSurfaceOutline(surface: string): void {
  useEffect(() => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`[data-skin-surface="${CSS.escape(surface)}"] { outline: 2px dashed var(--color-accent); outline-offset: 2px; }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet)
    }
  }, [surface])
}

export function useSurfacePick(onPick: (surface: string) => void): { picking: boolean; hovered: string | null; pick: () => void } {
  const [picking, setPicking] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  useEffect(() => {
    if (!picking) {
      setHovered(null)
      return
    }
    const hoverSheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoverSheet]
    const targetSurface = (e: MouseEvent): string | null => {
      const direct = e.target as Element | null
      if (!direct || direct.closest('[data-theme-studio]')) return null
      const hit = direct.closest('[data-skin-surface]')?.getAttribute('data-skin-surface') ?? null
      if (hit && hit !== 'panel' && hit !== 'app') return hit
      // Check full hit stack (e.g. when a chat/tabletop wrapper sits above or around specific surfaces)
      const stack = document.elementsFromPoint(e.clientX, e.clientY)
      for (const el of stack) {
        if (el.closest('[data-theme-studio]')) continue
        const s = el.getAttribute('data-skin-surface')
        if (s && s !== 'panel' && s !== 'app') return s
      }
      return hit
    }
    const move = (e: MouseEvent) => {
      const id = targetSurface(e)
      setHovered((prev) => (prev === id ? prev : id))
      hoverSheet.replaceSync(
        id ? `[data-skin-surface="${CSS.escape(id)}"]:not([data-theme-studio] *) { outline: 2px solid var(--color-accent) !important; outline-offset: 2px; cursor: crosshair !important; }` : ''
      )
    }
    const click = (e: MouseEvent) => {
      const id = targetSurface(e)
      e.preventDefault()
      e.stopPropagation()
      setPicking(false)
      if (id) onPick(id)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicking(false)
    }
    const timer = window.setTimeout(() => {
      window.addEventListener('mousemove', move, true)
      window.addEventListener('click', click, true)
    }, 0)
    window.addEventListener('keydown', key, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('click', click, true)
      window.removeEventListener('keydown', key, true)
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== hoverSheet)
    }
  }, [picking, onPick])
  return { picking, hovered, pick: () => setPicking(true) }
}
