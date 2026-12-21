import { Sprite } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import { sampleCurve } from '@shared/curves'
import { resolveVfxColorInt } from '../themePalette'
import { VfxTextureCache } from '../VfxTextureCache'
import { registerLayerFactory, VfxLayerNodeDef, type LayerRuntime, type LayerRuntimeContext, type LayerUpdateContext } from './registry'

const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)

class SpriteFlashRuntime implements LayerRuntime {
  private readonly sprite: Sprite
  private releaseCustomTex: (() => void) | null = null
  private alive = true
  private disposed = false

  constructor(
    private readonly def: VfxLayerDef,
    ctx: LayerRuntimeContext
  ) {
    this.sprite = new Sprite(VfxTextureCache.getSprite(def.sprite ?? 'starburst'))
    this.sprite.anchor.set(0.5)
    this.sprite.blendMode = def.blendMode ?? 'add'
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
    const dur = Math.max(40, this.def.durationMs ?? 320)
    const isLooping = this.def.playMode === 'looping'
    if (!isLooping && tMs >= dur) {
      this.sprite.alpha = 0
      this.alive = false
      return
    }
    if (isLooping && !u.emitting) {
      this.sprite.alpha = 0
      this.alive = false
      return
    }

    const normT = isLooping ? (tMs % dur) / dur : Math.min(1, tMs / dur)
    const params = this.def.params ?? {}
    const size = Array.isArray(params.size) ? params.size : [96, 96]
    const w = num(size[0], 96) * u.scale
    const h = num(size[1], 96) * u.scale
    const rotDeg = num(params.rotationDeg, 0)
    const spinDeg = num(params.spinDeg, 0)

    const scaleMult = sampleCurve(this.def.sizeCurve, normT, 0.5 + 0.7 * Math.sin(normT * Math.PI))
    const alphaMult = sampleCurve(this.def.alphaCurve, normT, Math.sin(normT * Math.PI))
    const tint = resolveVfxColorInt(this.def.color ?? 'accent', u.palette)

    this.sprite.x = u.origin.x
    this.sprite.y = u.origin.y
    this.sprite.width = Math.max(1, w * scaleMult)
    this.sprite.height = Math.max(1, h * scaleMult)
    this.sprite.rotation = ((rotDeg + spinDeg * (tMs * 0.001)) * Math.PI) / 180
    this.sprite.tint = tint
    this.sprite.alpha = Math.max(0, Math.min(1, alphaMult * u.intensity))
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

export class SpriteFlashLayer extends VfxLayerNodeDef {
  readonly id = 'sprite_flash'
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new SpriteFlashRuntime(def, ctx)
  }
}

registerLayerFactory(new SpriteFlashLayer(), 'builtin')
