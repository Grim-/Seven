import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef } from './registry'

/** Directional wind + sinusoidal gusting along any 2D direction vector. */
export class WindFieldBehavior extends VfxBehaviorDef {
  readonly id = 'wind_field'
  readonly label = 'Wind Field'
  readonly group = 'Organic'
  readonly icon = 'Wind'
  readonly description = 'Directional wind drift and sinusoidal gusts along any 2D vector (petals, snow, smoke, embers)'
  readonly order = 28
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'direction', label: 'Direction', labels: ['X', 'Y'], min: -1, max: 1, step: 0.1, default: [1, 0] },
    { kind: 'number', id: 'strength', label: 'Steady Wind', min: -400, max: 400, step: 5, unit: 'px/s²', default: 18 },
    { kind: 'number', id: 'amplitude', label: 'Gust Sway', min: 0, max: 250, step: 2, unit: 'px/s', default: 28 },
    { kind: 'number', id: 'frequency', label: 'Gust Frequency', min: 0.1, max: 10, step: 0.1, unit: 'Hz', default: 1.6 }
  ]
  readonly defaultParams = { direction: [1, 0], strength: 18, amplitude: 28, frequency: 1.6 }

  apply(p: ParticleState, dt: number, params: Record<string, unknown>): void {
    const dir = Array.isArray(params.direction) ? params.direction : [1, 0]
    let dx = typeof dir[0] === 'number' ? dir[0] : 1
    let dy = typeof dir[1] === 'number' ? dir[1] : 0
    const len = Math.hypot(dx, dy)
    if (len > 0.0001) {
      dx /= len
      dy /= len
    } else {
      dx = 1
      dy = 0
    }
    const strength = typeof params.strength === 'number' ? params.strength : 18
    const amp = typeof params.amplitude === 'number' ? params.amplitude : 28
    const freq = typeof params.frequency === 'number' ? params.frequency : 1.6
    const t = p.ageMs * 0.001
    const gust = Math.sin(t * freq + p.seed) * amp
    p.vx += dx * strength * dt
    p.vy += dy * strength * dt
    p.x += dx * gust * dt
    p.y += dy * gust * dt
  }
}

registerParticleBehavior(new WindFieldBehavior(), 'builtin')
