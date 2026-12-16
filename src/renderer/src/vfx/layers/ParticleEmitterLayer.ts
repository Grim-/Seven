import { ParticleContainer, type Texture } from 'pixi.js'
import { createDefaultEmitterLayer, type VfxColorStop, type VfxLayerDef } from '@shared/vfx'
import { sampleCurve } from '@shared/curves'
import { resolveParticleBehavior, type BehaviorStepContext, type SubParticleSpawn } from '../behaviors/registry'
import type { SimParticle } from '../ParticlePool'
import { resolveSpawnShape } from '../shapes'
import { lerpTint, resolveVfxColorInt, type ResolvedVfxPalette } from '../themePalette'
import { VfxTextureCache } from '../VfxTextureCache'
import {
  registerLayerFactory,
  type LayerFactory,
  type LayerRuntime,
  type LayerRuntimeContext,
  type LayerUpdateContext
} from './registry'


function sampleColor(
  stops: readonly VfxColorStop[] | undefined,
  t: number,
  palette: ResolvedVfxPalette,
  fallbackColor: number
): { tint: number; alpha: number } {
  if (!stops || !stops.length) return { tint: fallbackColor, alpha: 1 - t }
  if (t <= stops[0].t) {
    return { tint: resolveVfxColorInt(stops[0].color, palette, fallbackColor), alpha: stops[0].alpha }
  }
  const last = stops[stops.length - 1]
  if (t >= last.t) {
    return { tint: resolveVfxColorInt(last.color, palette, fallbackColor), alpha: last.alpha }
  }
  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i]
    const b = stops[i + 1]
    if (t >= a.t && t <= b.t) {
      const span = Math.max(0.0001, b.t - a.t)
      const k = (t - a.t) / span
      const ca = resolveVfxColorInt(a.color, palette, fallbackColor)
      const cb = resolveVfxColorInt(b.color, palette, fallbackColor)
      return {
        tint: lerpTint(ca, cb, k),
        alpha: a.alpha + (b.alpha - a.alpha) * k
      }
    }
  }
  return { tint: fallbackColor, alpha: 1 - t }
}

function randRange(lo: number, hi: number): number {
  return lo + Math.random() * Math.max(0, hi - lo)
}

class ParticleEmitterRuntime implements LayerRuntime {
  private readonly container: ParticleContainer
  private readonly active: SimParticle[] = []
  private readonly childParticles = new WeakSet<SimParticle>()
  private readonly firedBursts = new Set<number>()
  private texture: Texture
  private releaseCustomTex: (() => void) | null = null
  private emitCarry = 0
  private lastOriginX = 0
  private lastOriginY = 0
  private hasOrigin = false
  private disposed = false

  constructor(
    private readonly def: VfxLayerDef,
    private readonly ctx: LayerRuntimeContext
  ) {
    this.texture = VfxTextureCache.getSprite(def.sprite ?? 'soft_orb')
    this.container = new ParticleContainer({
      dynamicProperties: {
        position: true,
        scale: true,
        rotation: true,
        color: true
      }
    })
    if (def.blendMode && def.blendMode !== 'normal') {
      this.container.blendMode = def.blendMode
    }
    ctx.parent.addChild(this.container)

    if (def.customTileCrop?.assetId) {
      this.releaseCustomTex = VfxTextureCache.acquireTileCrop(def.customTileCrop, (tex) => {
        if (this.disposed) return
        this.texture = tex
        for (const p of this.active) p.sprite.texture = tex
      })
    } else if (def.customAssetId) {
      this.releaseCustomTex = VfxTextureCache.acquireCustom(def.customAssetId, (tex) => {
        if (this.disposed) return
        this.texture = tex
        for (const p of this.active) p.sprite.texture = tex
      })
    }
  }

  private spawnOne(u: LayerUpdateContext): void {
    const cap = this.def.maxParticles ?? 240
    if (this.active.length >= cap) return
    const p = this.ctx.pool.acquire(this.texture)
    if (!p) return

    const shape = resolveSpawnShape(this.def.shape?.kind ?? 'point')
    const pos = shape
      ? shape.sample({
          origin: u.origin,
          viewportWidth: u.viewportWidth,
          viewportHeight: u.viewportHeight,
          scale: u.scale,
          shape: this.def.shape ?? { kind: 'point' }
        })
      : { x: u.origin.x, y: u.origin.y }

    const angleMin = this.def.angleMinDeg ?? 0
    const angleMax = this.def.angleMaxDeg ?? 360
    const angleRad = (randRange(angleMin, angleMax) * Math.PI) / 180
    const speed = randRange(this.def.speedMin ?? 40, this.def.speedMax ?? 140) * u.scale

    p.x = pos.x
    p.y = pos.y
    p.vx = Math.cos(angleRad) * speed
    p.vy = Math.sin(angleRad) * speed
    p.baseSize = randRange(this.def.sizeMin ?? 8, this.def.sizeMax ?? 18) * u.scale
    p.size = p.baseSize
    p.maxLifeMs = randRange(this.def.lifeMinMs ?? 450, this.def.lifeMaxMs ?? 950)
    p.ageMs = 0
    p.rotation = Math.random() * Math.PI * 2
    p.sprite.x = p.x
    p.sprite.y = p.y

    this.container.addParticle(p.sprite)
    this.active.push(p)
  }

  update(u: LayerUpdateContext): void {
    if (this.disposed) return
    const startDelay = this.def.startDelayMs ?? 0
    const localTime = u.elapsedMs - startDelay
    const dur = this.def.durationMs ?? 0
    const inWindow = localTime >= 0 && (dur <= 0 || localTime <= dur)

    // Follow root delta when simulationSpace === 'local'
    if (this.def.simulationSpace === 'local' && this.hasOrigin) {
      const dx = u.origin.x - this.lastOriginX
      const dy = u.origin.y - this.lastOriginY
      if (dx !== 0 || dy !== 0) {
        for (const p of this.active) {
          p.x += dx
          p.y += dy
        }
      }
    }
    this.lastOriginX = u.origin.x
    this.lastOriginY = u.origin.y
    this.hasOrigin = true

    // Emission (continuous rate + timed bursts)
    if (u.emitting && inWindow) {
      const rate = (this.def.ratePerSec ?? 0) * Math.max(0.15, u.intensity)
      if (rate > 0) {
        this.emitCarry += rate * u.dt
        const count = Math.min(40, Math.floor(this.emitCarry))
        this.emitCarry -= count
        for (let i = 0; i < count; i += 1) this.spawnOne(u)
      }
      if (this.def.bursts?.length) {
        for (let bi = 0; bi < this.def.bursts.length; bi += 1) {
          if (this.firedBursts.has(bi)) continue
          const burst = this.def.bursts[bi]
          if (localTime >= burst.timeMs) {
            this.firedBursts.add(bi)
            const n = Math.max(1, Math.round(burst.count * Math.max(0.35, u.intensity)))
            for (let k = 0; k < n; k += 1) this.spawnOne(u)
          }
        }
      }
    }

    // Simulate active particles (swap-remove dead in O(1))
    const fallbackTint = resolveVfxColorInt(this.def.color ?? 'accent', u.palette)
    const texBaseW = Math.max(1, this.texture.width)
    const behaviors = this.def.behaviors ?? []
    const spawnChild = (spec: SubParticleSpawn) => {
      if (this.active.length >= 600) return
      const child = this.ctx.pool.acquire(this.texture)
      if (!child) return
      child.x = spec.x
      child.y = spec.y
      child.vx = spec.vx
      child.vy = spec.vy
      child.baseSize = spec.size
      child.size = spec.size
      child.maxLifeMs = spec.lifeMs
      child.ageMs = 0
      child.rotation = Math.random() * Math.PI * 2
      child.sprite.x = child.x
      child.sprite.y = child.y
      this.childParticles.add(child)
      this.container.addParticle(child.sprite)
      this.active.push(child)
    }
    const baseCtx: BehaviorStepContext = {
      origin: u.origin,
      elapsedSec: u.elapsedMs * 0.001,
      viewportWidth: u.viewportWidth,
      viewportHeight: u.viewportHeight,
      scale: u.scale,
      spawnChild
    }

    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const p = this.active[i]
      const isChild = this.childParticles.has(p)
      const stepCtx = isChild ? { ...baseCtx, isChild: true } : baseCtx
      p.ageMs += u.dt * 1000
      if (p.ageMs >= p.maxLifeMs) {
        const deathX = p.x
        const deathY = p.y
        if (!isChild) {
          for (const bDef of behaviors) {
            resolveParticleBehavior(bDef.kind)?.onDeath?.(p, bDef.params, stepCtx)
          }
        }
        this.childParticles.delete(p)
        this.container.removeParticle(p.sprite)
        this.ctx.pool.release(p)
        const lastIdx = this.active.length - 1
        if (i !== lastIdx) this.active[i] = this.active[lastIdx]
        this.active.pop()
        this.ctx.onParticleDeath?.({ x: deathX, y: deathY })
        continue
      }

      const normT = p.ageMs / Math.max(1, p.maxLifeMs)
      p.x += p.vx * u.dt
      p.y += p.vy * u.dt
      for (const bDef of behaviors) {
        resolveParticleBehavior(bDef.kind)?.apply(p, u.dt, bDef.params, stepCtx)
      }

      const sizeMult = sampleCurve(this.def.sizeCurve, normT, 1)
      const alphaMult = sampleCurve(this.def.alphaCurve, normT, 1)
      const { tint, alpha } = sampleColor(this.def.colorStops, normT, u.palette, fallbackTint)

      const pxScale = (p.baseSize * sizeMult) / texBaseW
      p.sprite.x = p.x
      p.sprite.y = p.y
      p.sprite.scaleX = pxScale
      p.sprite.scaleY = pxScale
      p.sprite.rotation = p.rotation
      p.sprite.tint = tint
      p.sprite.alpha = Math.max(0, Math.min(1, alpha * alphaMult * Math.min(1.25, u.intensity)))
    }
  }

  hasAliveWork(): boolean {
    return this.active.length > 0
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const p of this.active) {
      this.container.removeParticle(p.sprite)
      this.ctx.pool.release(p)
    }
    this.active.length = 0
    this.releaseCustomTex?.()
    this.releaseCustomTex = null
    this.container.removeFromParent()
    this.container.destroy({ children: false, texture: false, textureSource: false })
  }
}

export class ParticleEmitterLayerFactory implements LayerFactory {
  readonly id = 'particle_emitter'
  readonly kind = 'particle_emitter'
  readonly label = 'Particle Emitter'
  readonly group = 'VFX Layers'
  readonly icon = 'Sparkles'
  readonly tone = 'accent' as const
  readonly description = 'GPU-pooled particle burst or continuous stream with shapes & behaviors'
  readonly order = 10
  readonly outputs = [
    { id: 'onParticleDeath', label: 'On Particle Death', tone: 'cyan' as const },
    { id: 'onEnd', label: 'On End', tone: 'default' as const }
  ]
  readonly nodeBodyHeight = 44
  readonly emitsParticles = true
  newLayer(name?: string): VfxLayerDef {
    return createDefaultEmitterLayer(name)
  }
  summarize(layer: VfxLayerDef): string {
    const look = layer.customTileCrop ? 'Tilesheet' : layer.customAssetId ? 'Custom' : (layer.sprite ?? 'soft_orb')
    return `${look} · ${layer.ratePerSec ?? 0}/s`
  }
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime {
    return new ParticleEmitterRuntime(def, ctx)
  }
}

registerLayerFactory(new ParticleEmitterLayerFactory(), 'builtin')
