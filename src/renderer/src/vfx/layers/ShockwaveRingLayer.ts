import { Graphics } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import { resolveVfxColorInt } from '../themePalette'
import {
  registerLayerFactory,
  type VfxLayerSpec,
  type LayerRuntime,
  type LayerRuntimeContext,
  type LayerUpdateContext
} from './registry'

class ShockwaveRingRuntime implements LayerRuntime {
  private readonly gfx: Graphics
  private disposed = false
  private alive = true

  constructor(
    private readonly def: VfxLayerDef,
    ctx: LayerRuntimeContext
  ) {
    this.gfx = new Graphics()
    this.gfx.blendMode = def.blendMode ?? 'add'
    ctx.parent.addChild(this.gfx)
  }

  update(u: LayerUpdateContext): void {
    if (this.disposed) return
    const startDelay = this.def.startDelayMs ?? 0
    const localMs = u.elapsedMs - startDelay
    this.gfx.clear()
    if (localMs < 0) return

    const p = this.def.params ?? {}
    const dur = Math.max(120, this.def.durationMs ?? Number(p.ringDurationMs ?? 650))
    const ringCount = Math.max(1, Math.min(4, Math.round(Number(p.rings ?? 2))))
    const staggerMs = Math.max(0, Number(p.staggerMs ?? 120))
    const totalDur = dur + (ringCount - 1) * staggerMs

    if (localMs >= totalDur) {
      this.alive = false
      return
    }

    const startR = Number(p.startRadius ?? 8) * u.scale
    const endR = Number(p.endRadius ?? 140) * u.scale
    const baseThickness = Math.max(1, Number(p.thickness ?? 6) * u.scale)
    const colorInt = resolveVfxColorInt((p.color as any) ?? this.def.color ?? 'accent', u.palette)

    let drewAny = false
    for (let i = 0; i < ringCount; i++) {
      const t = (localMs - i * staggerMs) / dur
      if (t < 0 || t > 1) continue
      drewAny = true
      const easeOut = 1 - Math.pow(1 - t, 2.2)
      const radius = startR + (endR - startR) * easeOut
      const alpha = Math.max(0, Math.min(1, (1 - t) * u.intensity))
      const width = Math.max(1, baseThickness * (1 - t * 0.7))

      // Crisp primary ring + softer outer halo
      this.gfx
        .circle(u.origin.x, u.origin.y, radius)
        .stroke({ width: width * 2.2, color: colorInt, alpha: alpha * 0.28 })
      this.gfx
        .circle(u.origin.x, u.origin.y, radius)
        .stroke({ width, color: colorInt, alpha })
    }

    this.alive = drewAny || localMs < totalDur
  }

  hasAliveWork(): boolean {
    return this.alive
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.alive = false
    this.gfx.removeFromParent()
    this.gfx.destroy()
  }
}

export class ShockwaveRingLayerFactory implements VfxLayerSpec {
  readonly id = 'shockwave_ring'
  readonly kind = 'shockwave_ring'

  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new ShockwaveRingRuntime(def, ctx)
  }
}

registerLayerFactory(new ShockwaveRingLayerFactory(), 'builtin')
