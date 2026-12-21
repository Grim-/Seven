import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerMotionDriver, VfxMotionDriverDef, type MotionStepInput, type Point2D } from './registry'

export class OrbitMotion extends VfxMotionDriverDef {
  readonly id = 'orbit'
  readonly label = 'Orbiting'
  readonly group = 'Trajectory'
  readonly icon = 'Orbit'
  readonly description = 'Continuous circular orbit around anchor'
  readonly order = 40
  readonly inPlace = true
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'orbitRadius', label: 'Radius', min: 4, max: 300, step: 2, unit: 'px', default: 42 },
    { kind: 'number', id: 'orbitSpeed', label: 'Angular Speed', min: -16, max: 16, step: 0.2, unit: 'rad/s', default: 4.2 }
  ]
  readonly defaultParams = { orbitRadius: 42, orbitSpeed: 4.2 }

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

registerMotionDriver(new OrbitMotion(), 'builtin')
