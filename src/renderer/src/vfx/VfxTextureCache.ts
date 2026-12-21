import { Texture } from 'pixi.js'
import { parseSpriteRef } from '@shared/spriteAtlas'
import { VFX_SPRITE_CATALOG, type BuiltinVfxSpriteKey, type VfxSpriteCrop, type VfxSpriteKey } from '@shared/vfx'
import { readImage } from '../lib/assetSource'
import { useData } from '../store/data'
import { registerVfxSprite, resolveVfxSprite } from './sprites/registry'

const SPRITE_SIZE = 128

type ProceduralDrawer = (ctx: CanvasRenderingContext2D, s: number) => void

const white = (a: number): string => `hsl(0 0% 100% / ${a})`
const WHITE_OPAQUE = white(1)
const WHITE_MID = white(0.55)
const WHITE_SOFT = white(0.25)
const WHITE_ZERO = white(0)

function drawRegularPolygon(ctx: CanvasRenderingContext2D, s: number, sides: number, rotationRad = -Math.PI / 2, radiusScale = 0.84): void {
  const half = s / 2
  const r = half * radiusScale
  ctx.fillStyle = WHITE_OPAQUE
  ctx.beginPath()
  for (let i = 0; i < sides; i += 1) {
    const a = rotationRad + (i * Math.PI * 2) / sides
    const x = half + Math.cos(a) * r
    const y = half + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
}

function drawStarPolygon(ctx: CanvasRenderingContext2D, s: number, points: number, innerRatio: number, outerRatio = 0.88, rotationRad = -Math.PI / 2): void {
  const half = s / 2
  const total = points * 2
  ctx.fillStyle = WHITE_OPAQUE
  ctx.beginPath()
  for (let i = 0; i < total; i += 1) {
    const a = rotationRad + (i * Math.PI) / points
    const r = half * (i % 2 === 0 ? outerRatio : innerRatio)
    const x = half + Math.cos(a) * r
    const y = half + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
}

const PROCEDURAL_DRAWERS: Record<BuiltinVfxSpriteKey, ProceduralDrawer> = {
  // ── Gradients & Glows ──
  soft_orb: (ctx, s) => {
    const half = s / 2
    const g = ctx.createRadialGradient(half, half, 0, half, half, half)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.35, white(0.65))
    g.addColorStop(0.7, white(0.18))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  },
  hot_core: (ctx, s) => {
    const half = s / 2
    const g = ctx.createRadialGradient(half, half, 0, half, half, half)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.22, WHITE_OPAQUE)
    g.addColorStop(0.38, white(0.6))
    g.addColorStop(0.72, white(0.14))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  },
  halo_ring: (ctx, s) => {
    const half = s / 2
    const g = ctx.createRadialGradient(half, half, half * 0.25, half, half, half)
    g.addColorStop(0, WHITE_ZERO)
    g.addColorStop(0.42, WHITE_ZERO)
    g.addColorStop(0.64, WHITE_OPAQUE)
    g.addColorStop(0.8, white(0.45))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  },
  grad_linear: (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0)
    g.addColorStop(0, WHITE_ZERO)
    g.addColorStop(0.28, white(0.35))
    g.addColorStop(0.72, white(0.85))
    g.addColorStop(0.92, WHITE_OPAQUE)
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(0, s * 0.2, s, s * 0.6)
  },
  grad_vertical: (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s)
    g.addColorStop(0, WHITE_ZERO)
    g.addColorStop(0.25, white(0.45))
    g.addColorStop(0.55, WHITE_OPAQUE)
    g.addColorStop(0.85, white(0.3))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(s * 0.14, 0, s * 0.72, s)
  },
  grad_diamond: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(half, s * 0.04)
    ctx.lineTo(s * 0.96, half)
    ctx.lineTo(half, s * 0.96)
    ctx.lineTo(s * 0.04, half)
    ctx.closePath()
    ctx.clip()
    const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.85)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.45, white(0.62))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
    ctx.restore()
  },
  grad_conic: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.beginPath()
    ctx.arc(half, half, half * 0.86, 0, Math.PI * 2)
    ctx.clip()
    if (typeof ctx.createConicGradient === 'function') {
      const g = ctx.createConicGradient(-Math.PI / 2, half, half)
      g.addColorStop(0, WHITE_OPAQUE)
      g.addColorStop(0.35, white(0.5))
      g.addColorStop(0.75, white(0.08))
      g.addColorStop(1, WHITE_ZERO)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, s, s)
    } else {
      const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.86)
      g.addColorStop(0, WHITE_OPAQUE)
      g.addColorStop(1, WHITE_ZERO)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, s, s)
    }
    ctx.globalCompositeOperation = 'destination-in'
    const mask = ctx.createRadialGradient(half, half, half * 0.18, half, half, half * 0.86)
    mask.addColorStop(0, WHITE_ZERO)
    mask.addColorStop(0.35, WHITE_OPAQUE)
    mask.addColorStop(0.88, WHITE_OPAQUE)
    mask.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = mask
    ctx.fillRect(0, 0, s, s)
    ctx.restore()
  },
  grad_pill: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.translate(half, half)
    ctx.scale(1, 0.34)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.94)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.4, white(0.82))
    g.addColorStop(0.78, white(0.24))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, half * 0.94, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  },
  lens_flare: (ctx, s) => {
    const half = s / 2
    // Wide anamorphic horizontal streak
    ctx.save()
    ctx.translate(half, half)
    ctx.scale(1, 0.11)
    const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, half)
    hg.addColorStop(0, WHITE_OPAQUE)
    hg.addColorStop(0.4, white(0.65))
    hg.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = hg
    ctx.beginPath()
    ctx.arc(0, 0, half, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // Subtle vertical spike
    ctx.save()
    ctx.translate(half, half)
    ctx.scale(0.14, 0.72)
    const vg = ctx.createRadialGradient(0, 0, 0, 0, 0, half)
    vg.addColorStop(0, WHITE_OPAQUE)
    vg.addColorStop(0.5, white(0.35))
    vg.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = vg
    ctx.beginPath()
    ctx.arc(0, 0, half, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // Radiant core
    const cg = ctx.createRadialGradient(half, half, 0, half, half, half * 0.42)
    cg.addColorStop(0, WHITE_OPAQUE)
    cg.addColorStop(0.35, white(0.75))
    cg.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = cg
    ctx.fillRect(0, 0, s, s)
  },
  bokeh_disc: (ctx, s) => {
    const half = s / 2
    const r = half * 0.84
    const g = ctx.createRadialGradient(half, half, 0, half, half, r)
    g.addColorStop(0, white(0.24))
    g.addColorStop(0.72, white(0.34))
    g.addColorStop(0.9, white(0.88))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(half, half, r, 0, Math.PI * 2)
    ctx.fill()
  },

  // ── Solid Shapes ──
  solid_circle: (ctx, s) => {
    const half = s / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.arc(half, half, half * 0.84, 0, Math.PI * 2)
    ctx.fill()
  },
  solid_square: (ctx, s) => {
    const pad = s * 0.14
    ctx.fillStyle = WHITE_OPAQUE
    ctx.fillRect(pad, pad, s - pad * 2, s - pad * 2)
  },
  rounded_square: (ctx, s) => {
    const pad = s * 0.14
    const w = s - pad * 2
    const r = s * 0.16
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(pad + r, pad)
    ctx.arcTo(pad + w, pad, pad + w, pad + w, r)
    ctx.arcTo(pad + w, pad + w, pad, pad + w, r)
    ctx.arcTo(pad, pad + w, pad, pad, r)
    ctx.arcTo(pad, pad, pad + w, pad, r)
    ctx.closePath()
    ctx.fill()
  },
  solid_triangle: (ctx, s) => {
    drawRegularPolygon(ctx, s, 3, -Math.PI / 2, 0.86)
  },
  solid_diamond: (ctx, s) => {
    drawRegularPolygon(ctx, s, 4, -Math.PI / 2, 0.88)
  },
  solid_pentagon: (ctx, s) => {
    drawRegularPolygon(ctx, s, 5, -Math.PI / 2, 0.86)
  },
  solid_hexagon: (ctx, s) => {
    drawRegularPolygon(ctx, s, 6, 0, 0.86)
  },
  solid_octagon: (ctx, s) => {
    drawRegularPolygon(ctx, s, 8, Math.PI / 8, 0.86)
  },
  solid_pill: (ctx, s) => {
    const h = s * 0.36
    const y = (s - h) / 2
    const r = h / 2
    const x0 = s * 0.1
    const x1 = s * 0.9
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(x0 + r, y)
    ctx.lineTo(x1 - r, y)
    ctx.arc(x1 - r, y + r, r, -Math.PI / 2, Math.PI / 2)
    ctx.lineTo(x0 + r, y + h)
    ctx.arc(x0 + r, y + r, r, Math.PI / 2, -Math.PI / 2)
    ctx.closePath()
    ctx.fill()
  },
  solid_chevron: (ctx, s) => {
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(s * 0.18, s * 0.18)
    ctx.lineTo(s * 0.56, s * 0.18)
    ctx.lineTo(s * 0.86, s * 0.5)
    ctx.lineTo(s * 0.56, s * 0.82)
    ctx.lineTo(s * 0.18, s * 0.82)
    ctx.lineTo(s * 0.48, s * 0.5)
    ctx.closePath()
    ctx.fill()
  },
  solid_cross: (ctx, s) => {
    const arm = s * 0.24
    const pad = s * 0.14
    const c = (s - arm) / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.fillRect(c, pad, arm, s - pad * 2)
    ctx.fillRect(pad, c, s - pad * 2, arm)
  },
  solid_heart: (ctx, s) => {
    const half = s / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(half, s * 0.84)
    ctx.bezierCurveTo(s * 0.12, s * 0.58, s * 0.08, s * 0.24, s * 0.3, s * 0.18)
    ctx.bezierCurveTo(s * 0.42, s * 0.15, half, s * 0.26, half, s * 0.34)
    ctx.bezierCurveTo(half, s * 0.26, s * 0.58, s * 0.15, s * 0.7, s * 0.18)
    ctx.bezierCurveTo(s * 0.92, s * 0.24, s * 0.88, s * 0.58, half, s * 0.84)
    ctx.closePath()
    ctx.fill()
  },

  // ── Energy, Spells & Combat ──
  hard_spark: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.translate(half, half)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, half)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.32, WHITE_OPAQUE)
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(0, 0, half * 0.95, half * 0.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  },
  ring: (ctx, s) => {
    const half = s / 2
    ctx.strokeStyle = WHITE_OPAQUE
    ctx.lineWidth = s * 0.075
    ctx.beginPath()
    ctx.arc(half, half, half * 0.82, 0, Math.PI * 2)
    ctx.stroke()
  },
  double_ring: (ctx, s) => {
    const half = s / 2
    ctx.strokeStyle = WHITE_OPAQUE
    ctx.lineWidth = s * 0.055
    ctx.beginPath()
    ctx.arc(half, half, half * 0.84, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = white(0.75)
    ctx.lineWidth = s * 0.04
    ctx.beginPath()
    ctx.arc(half, half, half * 0.54, 0, Math.PI * 2)
    ctx.stroke()
  },
  star: (ctx, s) => {
    drawStarPolygon(ctx, s, 4, 0.22, 0.92, 0)
  },
  star_5: (ctx, s) => {
    drawStarPolygon(ctx, s, 5, 0.4, 0.88, -Math.PI / 2)
  },
  star_6: (ctx, s) => {
    drawStarPolygon(ctx, s, 6, 0.28, 0.9, -Math.PI / 2)
  },
  starburst: (ctx, s) => {
    drawStarPolygon(ctx, s, 12, 0.22, 0.94, 0)
  },
  crescent: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.arc(half, half, half * 0.82, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(half + s * 0.18, half - s * 0.04, half * 0.72, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  },
  lightning_bolt: (ctx, s) => {
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(s * 0.58, s * 0.06)
    ctx.lineTo(s * 0.24, s * 0.54)
    ctx.lineTo(s * 0.49, s * 0.54)
    ctx.lineTo(s * 0.36, s * 0.94)
    ctx.lineTo(s * 0.78, s * 0.42)
    ctx.lineTo(s * 0.52, s * 0.42)
    ctx.closePath()
    ctx.fill()
  },
  spiral_vortex: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.strokeStyle = WHITE_OPAQUE
    ctx.lineCap = 'round'
    for (let arm = 0; arm < 2; arm += 1) {
      const offset = arm * Math.PI
      for (let i = 1; i < 42; i += 1) {
        const t0 = (i - 1) / 42
        const t1 = i / 42
        const a0 = offset + t0 * Math.PI * 3.1
        const a1 = offset + t1 * Math.PI * 3.1
        const r0 = t0 * half * 0.86
        const r1 = t1 * half * 0.86
        ctx.strokeStyle = white(Math.sin(t1 * Math.PI))
        ctx.lineWidth = Math.max(1.5, (1 - t1 * 0.55) * s * 0.07)
        ctx.beginPath()
        ctx.moveTo(half + Math.cos(a0) * r0, half + Math.sin(a0) * r0)
        ctx.lineTo(half + Math.cos(a1) * r1, half + Math.sin(a1) * r1)
        ctx.stroke()
      }
    }
    ctx.restore()
  },

  // ── Nature, Weather & Organic ──
  rain_streak: (ctx, s) => {
    const half = s / 2
    const g = ctx.createLinearGradient(0, half, s, half)
    g.addColorStop(0, WHITE_ZERO)
    g.addColorStop(0.72, WHITE_MID)
    g.addColorStop(1, WHITE_OPAQUE)
    ctx.strokeStyle = g
    ctx.lineWidth = s * 0.065
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(s * 0.06, half)
    ctx.lineTo(s * 0.94, half)
    ctx.stroke()
  },
  smoke_puff: (ctx, s) => {
    const half = s / 2
    const offsets: [number, number, number][] = [
      [0, 0, half * 0.72],
      [-half * 0.24, -half * 0.14, half * 0.52],
      [half * 0.22, half * 0.14, half * 0.5],
      [half * 0.18, -half * 0.2, half * 0.42]
    ]
    for (const [ox, oy, rad] of offsets) {
      const g = ctx.createRadialGradient(half + ox, half + oy, 0, half + ox, half + oy, rad)
      g.addColorStop(0, WHITE_SOFT)
      g.addColorStop(0.55, white(0.18))
      g.addColorStop(1, WHITE_ZERO)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(half + ox, half + oy, rad, 0, Math.PI * 2)
      ctx.fill()
    }
  },
  wispy_cloud: (ctx, s) => {
    const half = s / 2
    const puffs: [number, number, number, number][] = [
      [-half * 0.34, half * 0.06, half * 0.42, half * 0.24],
      [0, -half * 0.06, half * 0.56, half * 0.32],
      [half * 0.34, half * 0.08, half * 0.4, half * 0.22]
    ]
    for (const [ox, oy, rx, ry] of puffs) {
      ctx.save()
      ctx.translate(half + ox, half + oy)
      ctx.scale(1, ry / rx)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
      g.addColorStop(0, white(0.36))
      g.addColorStop(0.6, white(0.14))
      g.addColorStop(1, WHITE_ZERO)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  },
  flame_wisp: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(half, s * 0.08)
    ctx.bezierCurveTo(s * 0.78, s * 0.38, s * 0.84, s * 0.72, half, s * 0.92)
    ctx.bezierCurveTo(s * 0.16, s * 0.72, s * 0.22, s * 0.38, half, s * 0.08)
    ctx.closePath()
    const g = ctx.createRadialGradient(half, s * 0.64, s * 0.04, half, s * 0.56, half * 0.8)
    g.addColorStop(0, WHITE_OPAQUE)
    g.addColorStop(0.55, white(0.75))
    g.addColorStop(1, white(0.1))
    ctx.fillStyle = g
    ctx.fill()
    ctx.restore()
  },
  droplet: (ctx, s) => {
    const half = s / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(half, s * 0.1)
    ctx.bezierCurveTo(s * 0.78, s * 0.46, s * 0.82, s * 0.76, half, s * 0.88)
    ctx.bezierCurveTo(s * 0.18, s * 0.76, s * 0.22, s * 0.46, half, s * 0.1)
    ctx.closePath()
    ctx.fill()
  },
  bubble: (ctx, s) => {
    const half = s / 2
    const r = half * 0.82
    const g = ctx.createRadialGradient(half, half, r * 0.2, half, half, r)
    g.addColorStop(0, white(0.06))
    g.addColorStop(0.76, white(0.18))
    g.addColorStop(0.94, white(0.92))
    g.addColorStop(1, WHITE_ZERO)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(half, half, r, 0, Math.PI * 2)
    ctx.fill()
    // Specular highlight arc
    ctx.fillStyle = white(0.88)
    ctx.beginPath()
    ctx.ellipse(half - r * 0.32, half - r * 0.34, r * 0.22, r * 0.12, -0.65, 0, Math.PI * 2)
    ctx.fill()
  },
  petal: (ctx, s) => {
    const half = s / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.ellipse(half, half, half * 0.68, half * 0.34, -0.35, 0, Math.PI * 2)
    ctx.fill()
  },
  leaf: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(s * 0.14, s * 0.82)
    ctx.quadraticCurveTo(s * 0.18, s * 0.2, s * 0.86, s * 0.16)
    ctx.quadraticCurveTo(s * 0.8, s * 0.8, s * 0.14, s * 0.82)
    ctx.closePath()
    ctx.fill()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = white(0.45)
    ctx.lineWidth = s * 0.03
    ctx.beginPath()
    ctx.moveTo(s * 0.2, s * 0.78)
    ctx.lineTo(half + s * 0.24, half - s * 0.24)
    ctx.stroke()
    ctx.restore()
  },
  snowflake: (ctx, s) => {
    const half = s / 2
    ctx.save()
    ctx.translate(half, half)
    ctx.strokeStyle = WHITE_OPAQUE
    ctx.lineCap = 'round'
    ctx.lineWidth = s * 0.05
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate(Math.PI / 3)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -half * 0.84)
      ctx.moveTo(0, -half * 0.45)
      ctx.lineTo(-half * 0.22, -half * 0.64)
      ctx.moveTo(0, -half * 0.45)
      ctx.lineTo(half * 0.22, -half * 0.64)
      ctx.stroke()
    }
    ctx.restore()
  },
  shard: (ctx, s) => {
    const half = s / 2
    ctx.fillStyle = WHITE_OPAQUE
    ctx.beginPath()
    ctx.moveTo(half, s * 0.06)
    ctx.lineTo(s * 0.78, half)
    ctx.lineTo(half, s * 0.94)
    ctx.lineTo(s * 0.22, half)
    ctx.closePath()
    ctx.fill()
  }
}

interface CustomCacheEntry {
  texture: Texture
  refCount: number
  evictTimer: ReturnType<typeof setTimeout> | null
}

const EVICT_GRACE_MS = 15_000

/**
 * Shared procedural sprite atlas + reference-counted custom asset texture cache.
 * Built-in procedural sprites stay resident (~64 KB); custom vault textures are ref-counted
 * and destroyed after 15s idle grace so GPU memory never leaks across scene switches.
 */
class VfxTextureCacheImpl {
  private procedural = new Map<string, Texture>()
  private previewUrls = new Map<string, string>()
  private custom = new Map<string, CustomCacheEntry>()
  private pending = new Map<string, Promise<Texture | null>>()

  getSpritePreviewUrl(key: VfxSpriteKey = 'soft_orb'): string {
    const cached = this.previewUrls.get(key)
    if (cached) return cached
    if (typeof document === 'undefined') return ''
    const canvas = document.createElement('canvas')
    canvas.width = SPRITE_SIZE
    canvas.height = SPRITE_SIZE
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const draw = resolveVfxSprite(key)?.draw ?? PROCEDURAL_DRAWERS[key as BuiltinVfxSpriteKey] ?? PROCEDURAL_DRAWERS.soft_orb
      draw(ctx, SPRITE_SIZE)
    }
    const url = canvas.toDataURL('image/png')
    this.previewUrls.set(key, url)
    return url
  }

  getSprite(key: VfxSpriteKey = 'soft_orb'): Texture {
    const existing = this.procedural.get(key)
    if (existing) return existing
    const canvas = document.createElement('canvas')
    canvas.width = SPRITE_SIZE
    canvas.height = SPRITE_SIZE
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const draw = resolveVfxSprite(key)?.draw ?? PROCEDURAL_DRAWERS[key as BuiltinVfxSpriteKey] ?? PROCEDURAL_DRAWERS.soft_orb
      draw(ctx, SPRITE_SIZE)
    }
    const tex = Texture.from(canvas)
    this.procedural.set(key, tex)
    return tex
  }

  invalidateProcedural(key?: string): void {
    if (key) {
      this.procedural.get(key)?.destroy(true)
      this.procedural.delete(key)
      this.previewUrls.delete(key)
      return
    }
    for (const tex of this.procedural.values()) tex.destroy(true)
    this.procedural.clear()
    this.previewUrls.clear()
  }

  /** Acquires a ref-counted GPU texture cropped cleanly from a tilesheet / sprite-sheet asset. */
  acquireTileCrop(crop: VfxSpriteCrop, onReady: (tex: Texture) => void): () => void {
    const assetId = crop.assetId.trim()
    if (!assetId) return () => undefined
    const key = `tile:${assetId}:${crop.col}:${crop.row}:${crop.tileW}x${crop.tileH}`
    let released = false

    const hit = this.custom.get(key)
    if (hit) {
      if (hit.evictTimer) {
        clearTimeout(hit.evictTimer)
        hit.evictTimer = null
      }
      hit.refCount += 1
      onReady(hit.texture)
      return () => {
        if (released) return
        released = true
        this.releaseCustom(key)
      }
    }

    const load =
      this.pending.get(key) ??
      new Promise<Texture | null>((resolve) => {
        const asset = useData.getState().assets.find((a) => a.id === assetId)
        if (!asset || asset.kind !== 'image') {
          if (crop.previewDataUrl) {
            const img = new Image()
            img.onload = () => resolve(Texture.from(img))
            img.onerror = () => resolve(null)
            img.src = crop.previewDataUrl
            return
          }
          resolve(null)
          return
        }
        void readImage(asset.id)
          .then((bmp) => {
            if (!bmp) {
              resolve(null)
              return
            }
            const canvas = document.createElement('canvas')
            canvas.width = crop.tileW
            canvas.height = crop.tileH
            const ctx = canvas.getContext('2d')
            if (ctx) {
              ctx.drawImage(bmp, crop.col * crop.tileW, crop.row * crop.tileH, crop.tileW, crop.tileH, 0, 0, crop.tileW, crop.tileH)
            }
            bmp.close()
            resolve(Texture.from(canvas))
          })
          .catch(() => resolve(null))
      })
    this.pending.set(key, load)

    void load.then((tex) => {
      this.pending.delete(key)
      if (!tex) return
      let entry = this.custom.get(key)
      if (!entry) {
        entry = { texture: tex, refCount: 0, evictTimer: null }
        this.custom.set(key, entry)
      } else if (entry.texture !== tex) {
        tex.destroy(true)
      }
      if (released) {
        if (entry.refCount <= 0) this.scheduleEvict(key, entry)
        return
      }
      entry.refCount += 1
      onReady(entry.texture)
    })

    return () => {
      if (released) return
      released = true
      this.releaseCustom(key)
    }
  }

  acquireCustom(assetId: string, onReady: (tex: Texture) => void): () => void {
    const key = assetId.trim()
    if (!key) return () => undefined
    let released = false

    const hit = this.custom.get(key)
    if (hit) {
      if (hit.evictTimer) {
        clearTimeout(hit.evictTimer)
        hit.evictTimer = null
      }
      hit.refCount += 1
      onReady(hit.texture)
      return () => {
        if (released) return
        released = true
        this.releaseCustom(key)
      }
    }

    const load =
      this.pending.get(key) ??
      new Promise<Texture | null>((resolve) => {
        const ref = parseSpriteRef(key)
        const baseId = ref?.assetId ?? key
        const asset = useData.getState().assets.find((a) => a.id === baseId)
        if (!asset || asset.kind !== 'image') {
          resolve(null)
          return
        }
        void readImage(baseId)
          .then((bmp) => {
            if (!bmp) {
              resolve(null)
              return
            }
            if (ref && asset.atlas) {
              const slice = asset.atlas.sprites.find((s) => s.id === ref.spriteId)
              if (slice) {
                const inset = asset.atlas.bleedInset ?? 0
                const sx = slice.x + inset
                const sy = slice.y + inset
                const sw = Math.max(1, slice.w - inset * 2)
                const sh = Math.max(1, slice.h - inset * 2)
                const c = document.createElement('canvas')
                c.width = Math.max(1, Math.round(slice.w))
                c.height = Math.max(1, Math.round(slice.h))
                const cctx = c.getContext('2d')
                if (cctx) {
                  cctx.imageSmoothingEnabled = false
                  cctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height)
                  bmp.close()
                  resolve(Texture.from(c))
                  return
                }
              }
            }
            const c = document.createElement('canvas')
            c.width = bmp.width
            c.height = bmp.height
            const cctx = c.getContext('2d')
            if (cctx) cctx.drawImage(bmp, 0, 0)
            bmp.close()
            resolve(Texture.from(c))
          })
          .catch(() => resolve(null))
      })
    this.pending.set(key, load)

    void load.then((tex) => {
      this.pending.delete(key)
      if (!tex) return
      let entry = this.custom.get(key)
      if (!entry) {
        entry = { texture: tex, refCount: 0, evictTimer: null }
        this.custom.set(key, entry)
      } else if (entry.texture !== tex) {
        tex.destroy(true)
      }
      if (released) {
        if (entry.refCount <= 0) this.scheduleEvict(key, entry)
        return
      }
      entry.refCount += 1
      onReady(entry.texture)
    })

    return () => {
      if (released) return
      released = true
      this.releaseCustom(key)
    }
  }

  private releaseCustom(key: string): void {
    const entry = this.custom.get(key)
    if (!entry) return
    entry.refCount = Math.max(0, entry.refCount - 1)
    if (entry.refCount === 0) this.scheduleEvict(key, entry)
  }

  private scheduleEvict(key: string, entry: CustomCacheEntry): void {
    if (entry.evictTimer) clearTimeout(entry.evictTimer)
    entry.evictTimer = setTimeout(() => {
      const cur = this.custom.get(key)
      if (cur && cur.refCount === 0) {
        cur.texture.destroy(true)
        this.custom.delete(key)
      }
    }, EVICT_GRACE_MS)
  }

  purgeUnused(): void {
    for (const [key, entry] of this.custom.entries()) {
      if (entry.refCount <= 0) {
        if (entry.evictTimer) clearTimeout(entry.evictTimer)
        entry.texture.destroy(true)
        this.custom.delete(key)
      }
    }
  }

  stats(): { proceduralCount: number; customCached: number; customRefs: number } {
    let refs = 0
    for (const e of this.custom.values()) refs += e.refCount
    return { proceduralCount: this.procedural.size, customCached: this.custom.size, customRefs: refs }
  }
}

export const VfxTextureCache = new VfxTextureCacheImpl()

for (const entry of VFX_SPRITE_CATALOG) {
  const draw = PROCEDURAL_DRAWERS[entry.key]
  registerVfxSprite({ id: entry.key, label: entry.label, category: entry.category, draw }, 'builtin')
}

import.meta.glob('./sprites/defs/*.ts', { eager: true })
