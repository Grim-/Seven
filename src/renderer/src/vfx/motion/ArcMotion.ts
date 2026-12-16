import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerMotionDriver, VfxMotionDriverDef, type MotionStepInput, type Point2D } from './registry'

export class ArcMotion extends VfxMotionDriverDef {
  readonly id = 'arc'
  readonly label = 'Arcing / Lobbed'
  readonly group = 'Trajectory'
  readonly icon = 'TrendingUp'
  readonly description = 'Parabolic lob with configurable apex lift'
  readonly order = 20
  readonly travels = true
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'speed', label: 'Speed', min: 50, max: 2000, step: 25, unit: 'px/s', default: 460 },
    { kind: 'number', id: 'arcHeight', label: 'Arc Lift', min: 0, max: 300, step: 4, unit: 'px', default: 52 }
  ]
  readonly defaultParams = { speed: 460, arcHeight: 52 }

  evaluate({ origin, target, progress, config }: MotionStepInput): Point2D {
    const t = Math.max(0, Math.min(1, progress))
    const lift = config.arcHeight ?? 52
    return {
      x: origin.x + (target.x - origin.x) * t,
      y: origin.y + (target.y - origin.y) * t - Math.sin(t * Math.PI) * lift
    }
  }
}

registerMotionDriver(new ArcMotion(), 'builtin')
