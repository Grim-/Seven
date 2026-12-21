import { Sprite } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import { resolveVfxColorInt } from '../themePalette'
import { VfxTextureCache } from '../VfxTextureCache'
import {
  registerLayerFactory,
  type VfxLayerSpec,
  type LayerRuntime,
  type LayerRuntimeContext,
  type LayerUpdateContext
} from './registry'

class LightGlowRuntime implements LayerRuntime {
  private readonly sprite: Sprite
  private seed = Math.random() * 100
  private fade = 1
  private disposed = false
  private alive = true

  constructor(
    private readonly def: VfxLayerDef,
    ctx: LayerRuntimeContext
  ) {
    this.sprite = new Sprite(VfxTextureCache.getSprite('soft_orb'))
    this.sprite.anchor.set(0.5)
    this.sprite.blendMode = def.blendMode ?? 'add'
    ctx.parent.addChild(this.sprite)
  }

  update(u: LayerUpdateContext): void {
    if (this.disposed) return
    const startDelay = this.def.startDelayMs ?? 0
    const localMs = u.elapsedMs - startDelay
    if (localMs < 0) {
      this.sprite.alpha = 0
      return
    }
    const dur = this.def.durationMs ?? 0
    if (dur > 0) {
      if (localMs >= dur) {
        this.sprite.alpha = 0
        this.alive = false
        return
      }
      const norm = localMs / dur
      this.fade = norm < 0.15 ? norm / 0.15 : 1 - (norm - 0.15) / 0.85
    } else if (!u.emitting) {
      this.fade = Math.max(0, this.fade - u.dt * 4)
      if (this.fade <= 0.01) {
        this.sprite.alpha = 0
        this.alive = false
        return
      }
    }

    const flicker = this.def.lightFlicker ?? 0
    const wave = flicker > 0 ? 1 + Math.sin(u.elapsedMs * 0.022 + this.seed) * flicker : 1
    const radius = (this.def.lightRadius ?? 110) * u.scale * wave
    const intensity = (this.def.lightIntensity ?? 0.65) * u.intensity * this.fade

    this.sprite.x = u.origin.x
    this.sprite.y = u.origin.y
    this.sprite.width = radius * 2
    this.sprite.height = radius * 2
    this.sprite.tint = resolveVfxColorInt(this.def.lightColor ?? this.def.color ?? 'accent', u.palette)
    this.sprite.alpha = Math.max(0, Math.min(1, intensity))
  }

  hasAliveWork(): boolean {
    return this.alive && this.sprite.alpha > 0.01
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.alive = false
    this.sprite.removeFromParent()
    this.sprite.destroy({ texture: false, textureSource: false })
  }
}

export class LightGlowLayerFactory implements VfxLayerSpec {
  readonly id = 'light_glow'
  readonly kind = 'light_glow'
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new LightGlowRuntime(def, ctx)
  }
}

registerLayerFactory(new LightGlowLayerFactory(), 'builtin')
