import { Graphics } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import { sampleCurve } from '@shared/curves'
import { resolveVfxColorInt } from '../themePalette'
import { registerLayerFactory, VfxLayerNodeDef, type LayerRuntime, type LayerRuntimeContext, type LayerUpdateContext } from './registry'

const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)

class BeamBoltRuntime implements LayerRuntime {
  private readonly gfx: Graphics
  private alive = true
  private disposed = false
  private lastBucket = -1
  private offsets: number[] = []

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
    const delay = this.def.startDelayMs ?? 0
    const tMs = u.elapsedMs - delay
    if (tMs < 0) {
      this.gfx.clear()
      return
    }
    const dur = Math.max(60, this.def.durationMs ?? 380)
    const isLooping = this.def.playMode === 'looping'
    if ((!isLooping && tMs >= dur) || (isLooping && !u.emitting)) {
      this.gfx.clear()
      this.alive = false
      return
    }

    const normT = isLooping ? (tMs % dur) / dur : Math.min(1, tMs / dur)
    const params = this.def.params ?? {}
    const endOff = Array.isArray(params.endOffset) ? params.endOffset : [220, 0]
    const x0 = u.origin.x
    const y0 = u.origin.y
    const x1 = u.target ? u.target.x : x0 + num(endOff[0], 220) * u.scale
    const y1 = u.target ? u.target.y : y0 + num(endOff[1], 0) * u.scale

    const segments = Math.max(2, Math.min(48, Math.round(num(params.segments, 12))))
    const width = Math.max(1, num(params.width, 10) * u.scale)
    const jitter = Math.max(0, num(params.jitter, 18) * u.scale)
    const flickerHz = Math.max(0, num(params.flickerHz, 18))
    const bucket = flickerHz > 0 ? Math.floor((tMs * 0.001) * flickerHz) : 0

    if (bucket !== this.lastBucket || this.offsets.length !== segments + 1) {
      this.lastBucket = bucket
      this.offsets = Array.from({ length: segments + 1 }, (_, i) =>
        i === 0 || i === segments ? 0 : (Math.random() * 2 - 1) * jitter
      )
    }

    const dx = x1 - x0
    const dy = y1 - y0
    const len = Math.max(1, Math.hypot(dx, dy))
    const nx = -dy / len
    const ny = dx / len

    const alpha = Math.max(0, Math.min(1, sampleCurve(this.def.alphaCurve, normT, 1 - normT * 0.6) * u.intensity))
    const glowColor = resolveVfxColorInt(this.def.color ?? 'cyan', u.palette)
    const coreColor = resolveVfxColorInt('ink', u.palette)

    this.gfx.clear()
    const trace = () => {
      for (let i = 0; i <= segments; i++) {
        const f = i / segments
        const off = this.offsets[i] ?? 0
        const px = x0 + dx * f + nx * off
        const py = y0 + dy * f + ny * off
        if (i === 0) this.gfx.moveTo(px, py)
        else this.gfx.lineTo(px, py)
      }
    }

    // Outer glow pass
    trace()
    this.gfx.stroke({ width: width * 2.2, color: glowColor, alpha: alpha * 0.35, cap: 'round', join: 'round' })
    // Mid beam pass
    trace()
    this.gfx.stroke({ width, color: glowColor, alpha: alpha * 0.85, cap: 'round', join: 'round' })
    // Hot core pass
    trace()
    this.gfx.stroke({ width: Math.max(1.5, width * 0.35), color: coreColor, alpha, cap: 'round', join: 'round' })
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

export class BeamBoltLayer extends VfxLayerNodeDef {
  readonly id = 'beam_bolt'
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new BeamBoltRuntime(def, ctx)
  }
}

registerLayerFactory(new BeamBoltLayer(), 'builtin')
