import { Sprite } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import { resolveVfxColorInt } from '../themePalette'
import { VfxTextureCache } from '../VfxTextureCache'
import { registerLayerFactory, VfxLayerNodeDef, type LayerRuntime, type LayerRuntimeContext, type LayerUpdateContext } from './registry'

const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)

class DecalMarkRuntime implements LayerRuntime {
  private readonly sprite: Sprite
  private releaseCustomTex: (() => void) | null = null
  private anchored: { x: number; y: number } | null = null
  private alive = true
  private disposed = false

  constructor(
    private readonly def: VfxLayerDef,
    ctx: LayerRuntimeContext
  ) {
    this.sprite = new Sprite(VfxTextureCache.getSprite(def.sprite ?? 'halo_ring'))
    this.sprite.anchor.set(0.5)
    this.sprite.blendMode = def.blendMode ?? 'normal'
    this.sprite.alpha = 0
    ctx.parent.addChild(this.sprite)

    if (def.customTileCrop?.assetId) {
      this.releaseCustomTex = VfxTextureCache.acquireTileCrop(def.customTileCrop, (tex) => {
        if (!this.disposed) this.sprite.texture = tex
      })
    } else if (def.customAssetId) {
      this.releaseCustomTex = VfxTextureCache.acquireCustom(def.customAssetId, (tex) => {
        if (!this.disposed) this.sprite.texture = tex
      })
    }
  }

  update(u: LayerUpdateContext): void {
    if (this.disposed) return
    const delay = this.def.startDelayMs ?? 0
    const tMs = u.elapsedMs - delay
    if (tMs < 0) {
      this.sprite.alpha = 0
      return
    }
    if (!this.anchored) this.anchored = { x: u.origin.x, y: u.origin.y }

    const params = this.def.params ?? {}
    const fadeIn = Math.max(0, num(params.fadeInMs, 120))
    const hold = Math.max(0, num(params.holdMs, 1200))
    const fadeOut = Math.max(1, num(params.fadeOutMs, 600))
    const opacity = Math.max(0, Math.min(1, num(params.opacity, 0.85)))
    const isLooping = this.def.playMode === 'looping'

    let alpha = opacity
    if (fadeIn > 0 && tMs < fadeIn) {
      alpha = opacity * (tMs / fadeIn)
    } else if (!isLooping) {
      const outStart = fadeIn + hold
      if (tMs >= outStart + fadeOut) {
        this.sprite.alpha = 0
        this.alive = false
        return
      }
      if (tMs > outStart) {
        alpha = opacity * (1 - (tMs - outStart) / fadeOut)
      }
    } else if (!u.emitting) {
      this.sprite.alpha = 0
      this.alive = false
      return
    }

    const size = Array.isArray(params.size) ? params.size : [120, 120]
    this.sprite.x = this.anchored.x
    this.sprite.y = this.anchored.y
    this.sprite.width = Math.max(1, num(size[0], 120) * u.scale)
    this.sprite.height = Math.max(1, num(size[1], 120) * u.scale)
    this.sprite.rotation = (num(params.rotationDeg, 0) * Math.PI) / 180
    this.sprite.tint = resolveVfxColorInt(this.def.color ?? 'accent', u.palette)
    this.sprite.alpha = Math.max(0, Math.min(1, alpha * u.intensity))
  }

  hasAliveWork(): boolean {
    return this.alive
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.alive = false
    this.releaseCustomTex?.()
    this.releaseCustomTex = null
    this.sprite.removeFromParent()
    this.sprite.destroy()
  }
}

export class DecalMarkLayer extends VfxLayerNodeDef {
  readonly id = 'decal_mark'
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new DecalMarkRuntime(def, ctx)
  }
}

registerLayerFactory(new DecalMarkLayer(), 'builtin')
