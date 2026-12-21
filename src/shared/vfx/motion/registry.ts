import { registerVfxNode } from '../../extensions/vfx/nodes'
import { MotionNode } from '../nodes/MotionNode'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { VfxMotionConfig } from '../types'

export interface Point2D {
  x: number
  y: number
}

export interface MotionStepInput {
  origin: Point2D
  target: Point2D
  progress: number
  elapsedSec: number
  config: VfxMotionConfig
}

export interface MotionDriver extends RegisteredExtension {
  readonly kind: string
  readonly label: string
  readonly group?: string
  readonly icon?: string
  readonly description?: string
  readonly params?: readonly ExtensionParamField[]
  readonly defaultParams?: Record<string, unknown>
  /** The path travels from an origin to a target (the preview gives it both). */
  readonly travels?: boolean
  /** The path moves around its origin with no target (an orbit): it runs while nothing is travelled to. */
  readonly inPlace?: boolean
  evaluate(input: MotionStepInput): Point2D
}

/**
 * Base class for drop-in VFX Motion Drivers (projectile / trajectory paths).
 */
export abstract class VfxMotionDriverDef implements MotionDriver {
  abstract readonly id: string
  abstract readonly label: string
  readonly group: string = 'Trajectory'
  readonly icon: string = 'Move'
  readonly description?: string
  readonly order?: number
  readonly params: readonly ExtensionParamField[] = []
  readonly defaultParams: Record<string, unknown> = {}
  readonly travels: boolean = false
  readonly inPlace: boolean = false

  get kind(): string {
    return this.id
  }

  abstract evaluate(input: MotionStepInput): Point2D
}

export const vfxMotionRegistry = new ExtensionRegistry<MotionDriver>('vfx.motion')

export function registerMotionDriver(driver: MotionDriver, ownerId?: string): () => void {
  const normalized: MotionDriver = driver.id
    ? driver
    : Object.assign(driver, { id: driver.kind, label: driver.label || driver.kind })
  const offMotion = vfxMotionRegistry.register(normalized, ownerId)
  const offNode = registerVfxNode(new MotionNode(normalized), ownerId)
  return () => {
    offNode()
    offMotion()
  }
}

export function resolveMotionDriver(kind: string): MotionDriver | null {
  return vfxMotionRegistry.get(kind) ?? null
}

export function listMotionDrivers(): string[] {
  return vfxMotionRegistry.list().map((d) => d.kind)
}
