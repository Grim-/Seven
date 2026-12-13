export function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16)
  const own = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(own * alpha * 1000) / 1000})`
}

export type Rgba = [number, number, number, number]

export function withColorReader<T>(use: (read: (css: string, fallback?: string) => Rgba | null) => T): T {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  try {
    return use((css, fallback = '#000000') => {
      if (!g) return null
      probe.style.color = css
      g.clearRect(0, 0, 1, 1)
      g.fillStyle = fallback
      g.fillStyle = getComputedStyle(probe).color
      g.fillRect(0, 0, 1, 1)
      const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data
      return [r, gr, b, a / 255]
    })
  } finally {
    probe.remove()
  }
}

export function rgbaText([r, g, b, a]: Rgba): string {
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`
}

export function hexText([r, g, b, a]: Rgba, alpha = true): string {
  const two = (n: number) => Math.round(n).toString(16).padStart(2, '0')
  return `#${two(r)}${two(g)}${two(b)}${alpha && a < 1 ? two(a * 255) : ''}`
}

export function parseHexRgba(hex: string | undefined): Rgba | null {
  if (!hex || !hex.startsWith('#')) return null
  const raw = hex.slice(1)
  if (raw.length === 6 || raw.length === 8) {
    const r = parseInt(raw.slice(0, 2), 16)
    const g = parseInt(raw.slice(2, 4), 16)
    const b = parseInt(raw.slice(4, 6), 16)
    const a = raw.length === 8 ? parseInt(raw.slice(6, 8), 16) / 255 : 1
    if ([r, g, b, a].some((n) => Number.isNaN(n))) return null
    return [r, g, b, a]
  }
  return null
}

function compositeOver(top: Rgba, bottom: Rgba): Rgba {
  const a = top[3]
  return [
    top[0] * a + bottom[0] * (1 - a),
    top[1] * a + bottom[1] * (1 - a),
    top[2] * a + bottom[2] * (1 - a),
    1
  ]
}

function relativeLuminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 2.1 contrast ratio (1..21), compositing translucent bg over `underHex` (e.g. `--color-bg`). */
export function contrastRatio(bgHex: string | undefined, fgHex: string | undefined, underHex = '#090a0d'): number | null {
  const bg = parseHexRgba(bgHex)
  const fg = parseHexRgba(fgHex)
  if (!bg || !fg) return null
  const base = parseHexRgba(underHex) ?? ([9, 10, 13, 1] as Rgba)
  const solidBg = bg[3] < 1 ? compositeOver(bg, base) : bg
  const solidFg = fg[3] < 1 ? compositeOver(fg, solidBg) : fg
  const l1 = relativeLuminance(solidBg)
  const l2 = relativeLuminance(solidFg)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10
}
