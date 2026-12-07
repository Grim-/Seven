import type { VfxSpawnShapeDef } from '@shared/vfx'
import type { Point2D } from '../motion/registry'

export interface ShapeSampleContext {
  origin: Point2D
  viewportWidth: number
  viewportHeight: number
  scale: number
  shape: VfxSpawnShapeDef
}

export interface SpawnShape {
  readonly kind: string
  sample(ctx: ShapeSampleContext): Point2D
}

const REGISTRY = new Map<string, SpawnShape>()

export function registerSpawnShape(shape: SpawnShape): void {
  REGISTRY.set(shape.kind, shape)
}

export function resolveSpawnShape(kind: string): SpawnShape | null {
  return REGISTRY.get(kind) ?? null
}

export function listSpawnShapes(): string[] {
  return [...REGISTRY.keys()]
}
