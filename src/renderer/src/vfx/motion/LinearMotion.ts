import { registerMotionDriver, type MotionDriver, type MotionStepInput, type Point2D } from './registry'

export class LinearMotion implements MotionDriver {
  readonly kind = 'linear'
  evaluate({ origin, target, progress }: MotionStepInput): Point2D {
    const t = Math.max(0, Math.min(1, progress))
    return {
      x: origin.x + (target.x - origin.x) * t,
      y: origin.y + (target.y - origin.y) * t
    }
  }
}

registerMotionDriver(new LinearMotion())
