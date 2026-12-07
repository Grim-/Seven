import type { SimParticle } from '../ParticlePool'

export interface ParticleBehavior {
  readonly kind: string
  apply(p: SimParticle, dt: number, params: Record<string, unknown>): void
}

const REGISTRY = new Map<string, ParticleBehavior>()

export function registerParticleBehavior(behavior: ParticleBehavior): void {
  REGISTRY.set(behavior.kind, behavior)
}

export function resolveParticleBehavior(kind: string): ParticleBehavior | null {
  return REGISTRY.get(kind) ?? null
}

export function listParticleBehaviors(): string[] {
  return [...REGISTRY.keys()]
}
