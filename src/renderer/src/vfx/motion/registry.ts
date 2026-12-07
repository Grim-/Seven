import type { VfxMotionConfig } from '@shared/vfx'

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

export interface MotionDriver {
  readonly kind: string
  evaluate(input: MotionStepInput): Point2D
}

const REGISTRY = new Map<string, MotionDriver>()

export function registerMotionDriver(driver: MotionDriver): void {
  REGISTRY.set(driver.kind, driver)
}

export function resolveMotionDriver(kind: string): MotionDriver | null {
  return REGISTRY.get(kind) ?? null
}

export function listMotionDrivers(): string[] {
  return [...REGISTRY.keys()]
}
