import { registerMotionDriver, type MotionDriver, type MotionStepInput, type Point2D } from './registry'

export class BeamMotion implements MotionDriver {
  readonly kind = 'beam'
  evaluate({ origin, target, progress, config }: MotionStepInput): Point2D {
    const t = Math.max(0, Math.min(1, progress))
    const jitter = config.jitter ?? 18
    const fade = Math.sin(t * Math.PI)
    return {
      x: origin.x + (target.x - origin.x) * t + (Math.random() - 0.5) * jitter * fade,
      y: origin.y + (target.y - origin.y) * t + (Math.random() - 0.5) * jitter * fade
    }
  }
}

registerMotionDriver(new BeamMotion())
