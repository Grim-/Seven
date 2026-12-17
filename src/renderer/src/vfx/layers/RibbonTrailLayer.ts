import { Graphics } from 'pixi.js'
import { createDefaultRibbonLayer, type VfxLayerDef } from '@shared/vfx'
import type { Point2D } from '../motion/registry'
import { resolveVfxColorInt } from '../themePalette'
import {
  registerLayerFactory,
  type VfxLayerSpec,
  type LayerRuntime,
  type LayerRuntimeContext,
  type LayerUpdateContext
} from './registry'

class RibbonTrailRuntime implements LayerRuntime {
  private readonly gfx: Graphics
  private readonly points: Point2D[] = []
  private disposed = false

  constructor(
    private readonly def: VfxLayerDef,
    ctx: LayerRuntimeContext
  ) {
    this.gfx = new Graphics()
    if (def.blendMode && def.blendMode !== 'normal') {
      this.gfx.blendMode = def.blendMode
    }
    ctx.parent.addChild(this.gfx)
  }

  update(u: LayerUpdateContext): void {
    if (this.disposed) return
    const maxLen = Math.max(2, this.def.ribbonLength ?? 14)
    if (u.emitting) {
      this.points.push({ x: u.origin.x, y: u.origin.y })
      if (this.points.length > maxLen) this.points.shift()
    } else if (this.points.length > 0) {
      this.points.shift()
    }

    this.gfx.clear()
    if (this.points.length < 2) return
    const tint = resolveVfxColorInt(this.def.ribbonColor ?? this.def.color ?? 'accent', u.palette)
    const maxWidth = (this.def.ribbonWidth ?? 16) * u.scale

    for (let i = 1; i < this.points.length; i += 1) {
      const frac = i / (this.points.length - 1)
      const p0 = this.points[i - 1]
      const p1 = this.points[i]
      this.gfx
        .moveTo(p0.x, p0.y)
        .lineTo(p1.x, p1.y)
        .stroke({
          width: Math.max(1, maxWidth * frac),
          color: tint,
          alpha: frac * 0.85 * Math.min(1, u.intensity),
          cap: 'round'
        })
    }
  }

  hasAliveWork(): boolean {
    return this.points.length > 1
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.points.length = 0
    this.gfx.removeFromParent()
    this.gfx.destroy()
  }
}

export class RibbonTrailLayerFactory implements VfxLayerSpec {
  readonly id = 'ribbon_trail'
  readonly kind = 'ribbon_trail'
  readonly label = 'Ribbon Trail'
  readonly group = 'VFX Layers'
  readonly icon = 'Wind'
  readonly tone = 'cyan' as const
  readonly description = 'Tapered motion trail following projectile or anchor path'
  readonly order = 20
  readonly outputs = [{ id: 'onEnd', label: 'On End', tone: 'default' as const }]
  readonly defaultTrigger = 'onTravel'
  newLayer(name?: string): VfxLayerDef {
    return createDefaultRibbonLayer(name)
  }
  summarize(layer: VfxLayerDef): string {
    return `Width ${layer.ribbonWidth ?? 16}px · Len ${layer.ribbonLength ?? 14}`
  }
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new RibbonTrailRuntime(def, ctx)
  }
}

registerLayerFactory(new RibbonTrailLayerFactory(), 'builtin')
