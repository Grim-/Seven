import type { Container } from 'pixi.js'
import type { VfxLayerDef } from '@shared/vfx'
import type { Point2D } from '../motion/registry'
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

export interface LayerFactory {
  readonly kind: string
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime
}

const REGISTRY = new Map<string, LayerFactory>()

export function registerLayerFactory(factory: LayerFactory): void {
  REGISTRY.set(factory.kind, factory)
}

export function resolveLayerFactory(kind: string): LayerFactory | null {
  return REGISTRY.get(kind) ?? null
}

export function listLayerKinds(): string[] {
  return [...REGISTRY.keys()]
}
