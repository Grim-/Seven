import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerMotionDriver, VfxMotionDriverDef, type MotionStepInput, type Point2D } from './registry'

export class LinearMotion extends VfxMotionDriverDef {
  readonly id = 'linear'
  readonly label = 'Linear Projectile'
  readonly group = 'Trajectory'
  readonly icon = 'ArrowRight'
  readonly description = 'Direct straight-line travel from origin to target'
  readonly order = 10
  readonly travels = true
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'speed', label: 'Speed', min: 50, max: 2000, step: 25, unit: 'px/s', default: 520 }
  ]
  readonly defaultParams = { speed: 520 }

  evaluate({ origin, target, progress }: MotionStepInput): Point2D {
    const t = Math.max(0, Math.min(1, progress))
    return {
      x: origin.x + (target.x - origin.x) * t,
      y: origin.y + (target.y - origin.y) * t
    }
  }
}

registerMotionDriver(new LinearMotion(), 'builtin')
