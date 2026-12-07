import { registerMotionDriver, type MotionDriver, type MotionStepInput, type Point2D } from './registry'

export class OrbitMotion implements MotionDriver {
  readonly kind = 'orbit'
  evaluate({ origin, elapsedSec, config }: MotionStepInput): Point2D {
    const r = config.orbitRadius ?? 42
    const w = config.orbitSpeed ?? 4.2
    const a = elapsedSec * w
    return {
      x: origin.x + Math.cos(a) * r,
      y: origin.y + Math.sin(a) * r
    }
  }
}

registerMotionDriver(new OrbitMotion())
