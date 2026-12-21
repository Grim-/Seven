import type { Container } from 'pixi.js'
import { ExtensionRegistry } from '@shared/extensions/registry'
import type { VfxLayerDef } from '@shared/vfx'
import type { Point2D } from '@shared/vfx/motion/registry'
import type { ParticlePool } from '../ParticlePool'
import type { ResolvedVfxPalette } from '../themePalette'

export interface LayerRuntimeContext {
  parent: Container
  pool: ParticlePool
  palette: ResolvedVfxPalette
  viewportWidth: number
  viewportHeight: number
  scale: number
  intensity: number
  onParticleDeath?: (pos: Point2D) => void
}

export interface LayerUpdateContext {
  dt: number
  elapsedMs: number
  emitting: boolean
  origin: Point2D
  target?: Point2D
  viewportWidth: number
  viewportHeight: number
  scale: number
  intensity: number
  palette: ResolvedVfxPalette
}

export interface LayerRuntime {
  update(ctx: LayerUpdateContext): void
  hasAliveWork(): boolean
  dispose(): void
}

/**
 * How a VFX layer kind plays: `create` makes its Pixi runtime. Its node (ports, label, the layer config
 * it writes) is a `VfxLayerNode` in `shared/vfx/nodes/` with the same id.
 */
export interface VfxLayerSpec {
  readonly id: string
  readonly kind: string
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime
}

/** Base class for drop-in VFX layer runtimes (emitters, ribbons, lights, audio, screen fx, or custom GPU layers). */
export abstract class VfxLayerNodeDef implements VfxLayerSpec {
  abstract readonly id: string

  get kind(): string {
    return this.id
  }

  abstract create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime
}

export const vfxLayerRegistry = new ExtensionRegistry<VfxLayerSpec>('vfx.layers')

export function registerLayerFactory(factory: VfxLayerSpec, ownerId?: string): () => void {
  return vfxLayerRegistry.register(factory, ownerId)
}

export function resolveLayerFactory(kind: string): VfxLayerSpec | null {
  return vfxLayerRegistry.get(kind) ?? null
}
