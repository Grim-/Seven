import { registerVfxNode } from '../../extensions/vfx/nodes'
import { ShapeNode } from '../nodes/ShapeNode'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { VfxSpawnShapeDef as VfxSpawnShapeConfig } from '../types'
import type { Point2D } from '../motion/registry'

export interface ShapeSampleContext {
  origin: Point2D
  viewportWidth: number
  viewportHeight: number
  scale: number
  shape: VfxSpawnShapeConfig
}

export interface SpawnShape extends RegisteredExtension {
  readonly kind: string
  readonly label: string
  readonly group?: string
  readonly icon?: string
  readonly description?: string
  readonly params?: readonly ExtensionParamField[]
  readonly defaultParams?: Record<string, unknown>
  sample(ctx: ShapeSampleContext): Point2D
}

/**
 * Base class for drop-in VFX Spawn Shapes.
 * Subclass and call `registerSpawnShape(new MyShape())` (or drop into `vfx/shapes/defs/`).
 */
export abstract class VfxSpawnShapeDef implements SpawnShape {
  abstract readonly id: string
  abstract readonly label: string
  readonly group: string = 'Emitter Volume'
  readonly icon: string = 'Circle'
  readonly description?: string
  readonly order?: number
  readonly params: readonly ExtensionParamField[] = []
  readonly defaultParams: Record<string, unknown> = {}

  get kind(): string {
    return this.id
  }

  abstract sample(ctx: ShapeSampleContext): Point2D
}

export const vfxSpawnShapeRegistry = new ExtensionRegistry<SpawnShape>('vfx.shapes')

export function registerSpawnShape(shape: SpawnShape, ownerId?: string): () => void {
  const normalized: SpawnShape = shape.id
    ? shape
    : Object.assign(shape, { id: shape.kind, label: shape.label || shape.kind })
  const offShape = vfxSpawnShapeRegistry.register(normalized, ownerId)
  const offNode = registerVfxNode(new ShapeNode(normalized), ownerId)
  return () => {
    offNode()
    offShape()
  }
}

export function resolveSpawnShape(kind: string): SpawnShape | null {
  return vfxSpawnShapeRegistry.get(kind) ?? null
}

export function listSpawnShapes(): string[] {
  return vfxSpawnShapeRegistry.list().map((s) => s.kind)
}
