import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { SimParticle } from '../ParticlePool'
import { registerParticleBehavior, VfxBehaviorDef, type BehaviorStepContext } from './registry'

export class SubEmitterBehavior extends VfxBehaviorDef {
  readonly id = 'sub_emitter'
  readonly label = 'Sub-Emitter (On Death)'
  readonly group = 'Spawning'
  readonly icon = 'Sparkles'
  readonly description = 'Spawns a burst of secondary sparks/splashes whenever a parent particle dies.'
  readonly order = 65
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'number',
      id: 'count',
      label: 'Burst Count',
      min: 1,
      max: 16,
      step: 1,
      default: 4
    },
    {
      kind: 'number',
      id: 'speed',
      label: 'Burst Speed',
      min: 10,
      max: 420,
      step: 10,
      unit: 'px/s',
      default: 95
    },
    {
      kind: 'number',
      id: 'sizeScale',
      label: 'Child Size ×',
      min: 0.15,
      max: 1.5,
      step: 0.05,
      default: 0.55
    },
    {
      kind: 'number',
      id: 'lifeMs',
      label: 'Child Life',
      min: 80,
      max: 1800,
      step: 40,
      unit: 'ms',
      default: 360
    },
    {
      kind: 'number',
      id: 'inheritVel',
      label: 'Inherit Velocity',
      min: 0,
      max: 1,
      step: 0.05,
      default: 0.25
    }
  ]
  readonly defaultParams = { count: 4, speed: 95, sizeScale: 0.55, lifeMs: 360, inheritVel: 0.25 }

  apply(): void {
    // Triggers on particle death via `onDeath`.
  }

  onDeath(p: SimParticle, params: Record<string, unknown>, ctx?: BehaviorStepContext): void {
    if (!ctx?.spawnChild || ctx.isChild) return
    const count = Math.max(1, Math.min(16, Math.round(Number(params.count ?? 4))))
    const speed = Number(params.speed ?? 95) * (ctx.scale ?? 1)
    const sizeScale = Number(params.sizeScale ?? 0.55)
    const lifeMs = Math.max(60, Number(params.lifeMs ?? 360))
    const inherit = Number(params.inheritVel ?? 0.25)

    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55
      const spd = speed * (0.65 + Math.random() * 0.7)
      ctx.spawnChild({
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * spd + p.vx * inherit,
        vy: Math.sin(ang) * spd + p.vy * inherit,
        size: Math.max(2, p.baseSize * sizeScale),
        lifeMs: lifeMs * (0.75 + Math.random() * 0.5)
      })
    }
  }
}

registerParticleBehavior(new SubEmitterBehavior(), 'builtin')
