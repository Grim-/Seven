import { Graphics } from 'pixi.js'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { VfxLayerDef } from '@shared/vfx'
import { resolveVfxColorInt } from '../themePalette'
import {
  registerLayerFactory,
  type LayerFactory,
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

export class ShockwaveRingLayerFactory implements LayerFactory {
  readonly id = 'shockwave_ring'
  readonly kind = 'shockwave_ring'
  readonly label = 'Shockwave Ring'
  readonly group = 'VFX Layers'
  readonly icon = 'CircleDot'
  readonly tone = 'cyan' as const
  readonly description = 'Animated expanding procedural shockwave / ripple rings with zero particle overhead.'
  readonly order = 35
  readonly outputs = [{ id: 'onEnd', label: 'On End', tone: 'default' as const }]
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'startRadius', label: 'Start Radius', min: 2, max: 120, step: 2, unit: 'px', default: 8, group: 'Ring' },
    { kind: 'number', id: 'endRadius', label: 'End Radius', min: 24, max: 520, step: 8, unit: 'px', default: 140, group: 'Ring' },
    { kind: 'number', id: 'thickness', label: 'Line Thickness', min: 1, max: 32, step: 1, unit: 'px', default: 6, group: 'Ring' },
    { kind: 'number', id: 'rings', label: 'Wave Count', min: 1, max: 4, step: 1, default: 2, group: 'Timing' },
    { kind: 'number', id: 'staggerMs', label: 'Wave Stagger', min: 0, max: 400, step: 20, unit: 'ms', default: 120, group: 'Timing' },
    { kind: 'number', id: 'ringDurationMs', label: 'Wave Duration', min: 120, max: 2000, step: 40, unit: 'ms', default: 650, group: 'Timing' }
  ]

  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new ShockwaveRingRuntime(def, ctx)
  }
}

registerLayerFactory(new ShockwaveRingLayerFactory(), 'builtin')
