import { Particle, type Texture } from 'pixi.js'

export interface SimParticle {
  x: number
  y: number
  vx: number
  vy: number
  baseSize: number
  size: number
  rotation: number
  spinRad: number
  ageMs: number
  maxLifeMs: number
  alpha: number
  tint: number
  seed: number
  sprite: Particle
}

/**
 * Zero-GC object pool for `SimParticle` + paired PixiJS v8 `Particle` instances.
 * Enforces a hard `maxParticles` budget so memory stays strictly bounded.
 */
export class ParticlePool {
  private readonly free: SimParticle[] = []
  private _active = 0
  readonly maxParticles: number

  constructor(maxParticles = 2500) {
    this.maxParticles = maxParticles
  }

  get activeCount(): number {
    return this._active
  }

  get pooledCount(): number {
    return this.free.length
  }

  acquire(texture: Texture): SimParticle | null {
    if (this._active >= this.maxParticles) return null
    this._active += 1
    const recycled = this.free.pop()
    if (recycled) {
      recycled.x = 0
      recycled.y = 0
      recycled.vx = 0
      recycled.vy = 0
      recycled.baseSize = 12
      recycled.size = 12
      recycled.rotation = 0
      recycled.spinRad = 0
      recycled.ageMs = 0
      recycled.maxLifeMs = 1000
      recycled.alpha = 1
      recycled.tint = 0xffffff
      recycled.seed = Math.random() * 1000
      recycled.sprite.texture = texture
      recycled.sprite.anchorX = 0.5
      recycled.sprite.anchorY = 0.5
      recycled.sprite.alpha = 1
      recycled.sprite.rotation = 0
      return recycled
    }
    const sprite = new Particle({
      texture,
      anchorX: 0.5,
      anchorY: 0.5,
      x: 0,
      y: 0,
      alpha: 1
    })
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      baseSize: 12,
      size: 12,
      rotation: 0,
      spinRad: 0,
      ageMs: 0,
      maxLifeMs: 1000,
      alpha: 1,
      tint: 0xffffff,
      seed: Math.random() * 1000,
      sprite
    }
  }

  release(p: SimParticle): void {
    this._active = Math.max(0, this._active - 1)
    p.sprite.alpha = 0
    if (this.free.length < this.maxParticles) {
      this.free.push(p)
    }
  }

  clear(): void {
    this.free.length = 0
    this._active = 0
  }
}
