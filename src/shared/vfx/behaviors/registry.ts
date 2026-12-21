import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { Point2D } from '../motion/registry'
import type { ParticleState } from '../particle'

export interface SubParticleSpawn {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  lifeMs: number
}

export interface BehaviorStepContext {
  origin: Point2D
  elapsedSec: number
  viewportWidth: number
  viewportHeight: number
  scale: number
  /** True when the current particle was spawned by a SubEmitter (prevents infinite recursion). */
  isChild?: boolean
  /** Spawns a secondary child particle directly into the emitter's pool. */
  spawnChild?: (spec: SubParticleSpawn) => void
}

export interface ParticleBehavior extends RegisteredExtension {
  readonly kind: string
  readonly label: string
  readonly group?: string
  readonly icon?: string
  readonly description?: string
  readonly params?: readonly ExtensionParamField[]
  readonly defaultParams?: Record<string, unknown>
  apply(p: ParticleState, dt: number, params: Record<string, unknown>, ctx?: BehaviorStepContext): void
  onDeath?(p: ParticleState, params: Record<string, unknown>, ctx?: BehaviorStepContext): void
}

/**
 * Base class for drop-in VFX Particle Behaviors.
 * Subclass and call `registerParticleBehavior(new MyBehavior())` (or drop into `vfx/behaviors/defs/`).
 */
export abstract class VfxBehaviorDef implements ParticleBehavior {
  abstract readonly id: string
  abstract readonly label: string
  readonly group: string = 'Forces'
  readonly icon: string = 'Wind'
  readonly description?: string
  readonly order?: number
  readonly params: readonly ExtensionParamField[] = []
  readonly defaultParams: Record<string, unknown> = {}

  get kind(): string {
    return this.id
  }

  abstract apply(p: ParticleState, dt: number, params: Record<string, unknown>, ctx?: BehaviorStepContext): void
}

export const vfxBehaviorRegistry = new ExtensionRegistry<ParticleBehavior>('vfx.behaviors')

export function registerParticleBehavior(behavior: ParticleBehavior, ownerId?: string): () => void {
  const normalized: ParticleBehavior = behavior.id
    ? behavior
    : Object.assign(behavior, { id: behavior.kind, label: behavior.label || behavior.kind })
  return vfxBehaviorRegistry.register(normalized, ownerId)
}

export function resolveParticleBehavior(kind: string): ParticleBehavior | null {
  return vfxBehaviorRegistry.get(kind) ?? null
}

export function listParticleBehaviors(): string[] {
  return vfxBehaviorRegistry.list().map((b) => b.kind)
}
