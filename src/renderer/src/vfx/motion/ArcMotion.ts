import { registerMotionDriver, type MotionDriver, type MotionStepInput, type Point2D } from './registry'

export class ArcMotion implements MotionDriver {
  readonly kind = 'arc'
  evaluate({ origin, target, progress, config }: MotionStepInput): Point2D {
    const t = Math.max(0, Math.min(1, progress))
    const lift = config.arcHeight ?? 52
    return {
      x: origin.x + (target.x - origin.x) * t,
      y: origin.y + (target.y - origin.y) * t - Math.sin(t * Math.PI) * lift
    }
  }
}

registerMotionDriver(new ArcMotion())
