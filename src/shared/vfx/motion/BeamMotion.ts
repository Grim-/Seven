import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerMotionDriver, VfxMotionDriverDef, type MotionStepInput, type Point2D } from './registry'

export class BeamMotion extends VfxMotionDriverDef {
  readonly id = 'beam'
  readonly label = 'Jagged Beam / Bolt'
  readonly group = 'Trajectory'
  readonly icon = 'Zap'
  readonly description = 'Surging bolt path with mid-span electrical jitter'
  readonly order = 30
  readonly travels = true
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'speed', label: 'Speed', min: 100, max: 3000, step: 50, unit: 'px/s', default: 900 },
    { kind: 'number', id: 'jitter', label: 'Jitter', min: 0, max: 120, step: 2, unit: 'px', default: 18 }
  ]
  readonly defaultParams = { speed: 900, jitter: 18 }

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

registerMotionDriver(new BeamMotion(), 'builtin')
