import type { VfxColorToken, VfxColorValue } from '@shared/vfx'

const TOKEN_TO_CSS_VAR: Record<VfxColorToken, [string, string]> = {
  accent: ['--color-accent', '--color-ink'],
  'accent-soft': ['--color-accent-soft', '--color-accent'],
  alert: ['--color-alert', '--color-accent'],
  ok: ['--color-ok', '--color-accent'],
  ink: ['--color-ink', '--color-accent'],
  dim: ['--color-dim', '--color-ink'],
  cyan: ['--color-tint-cyan', '--color-cyan'],
  amber: ['--color-tint-amber', '--color-accent'],
  purple: ['--color-tint-purple', '--color-accent'],
  bg: ['--color-bg', '--color-dim']
}

let probeCtx: CanvasRenderingContext2D | null = null

function parseCssColorToInt(cssValue: string): number {
  if (!cssValue) return 0xffffff
  if (!probeCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = 1
    c.height = 1
    probeCtx = c.getContext('2d', { willReadFrequently: true })
  }
  if (!probeCtx) return 0xffffff
  probeCtx.clearRect(0, 0, 1, 1)
  probeCtx.fillStyle = cssValue
  probeCtx.fillRect(0, 0, 1, 1)
  const data = probeCtx.getImageData(0, 0, 1, 1).data
  return ((data[0] & 0xff) << 16) | ((data[1] & 0xff) << 8) | (data[2] & 0xff)
}

export type ResolvedVfxPalette = Record<VfxColorToken, number>

/** Resolves either a semantic theme token ('accent', 'cyan', ...) or any #rrggbb hex string to a 24-bit Pixi int. */
export function resolveVfxColorInt(
  value: VfxColorValue | undefined,
  palette: ResolvedVfxPalette,
  fallback = 0xffffff
): number {
  if (!value) return fallback
  if (value.startsWith('#') && value.length === 7) {
    const parsed = parseInt(value.slice(1), 16)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  return palette[value as VfxColorToken] ?? fallback
}

/** Converts a VfxColorValue (token or #rrggbb) into a concrete #rrggbb hex string for native color inputs. */
export function vfxColorToHex(value: VfxColorValue | undefined, palette?: ResolvedVfxPalette): string {
  if (value && value.startsWith('#') && value.length === 7) return value.toLowerCase()
  const pal = palette ?? readVfxThemePalette()
  const intVal = resolveVfxColorInt(value, pal, pal.accent)
  return `#${intVal.toString(16).padStart(6, '0')}`
}

/** Reads Seven's active CSS semantic theme variables and converts them to Pixi 24-bit tint integers. */
export function readVfxThemePalette(): ResolvedVfxPalette {
  const out = {} as ResolvedVfxPalette
  const style = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null
  for (const [token, [primary, fallback]] of Object.entries(TOKEN_TO_CSS_VAR) as [
    VfxColorToken,
    [string, string]
  ][]) {
    const raw = style ? style.getPropertyValue(primary).trim() || style.getPropertyValue(fallback).trim() : ''
    out[token] = parseCssColorToInt(raw)
  }
  return out
}

export function lerpTint(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t))
  const ar = (a >> 16) & 0xff
  const ag = (a >> 8) & 0xff
  const ab = a & 0xff
  const br = (b >> 16) & 0xff
  const bg = (b >> 8) & 0xff
  const bb = b & 0xff
  const r = Math.round(ar + (br - ar) * k)
  const g = Math.round(ag + (bg - ag) * k)
  const bl = Math.round(ab + (bb - ab) * k)
  return (r << 16) | (g << 8) | bl
}
