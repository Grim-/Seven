import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { ParticleState } from '../particle'
import { registerParticleBehavior, VfxBehaviorDef, type BehaviorStepContext } from './registry'

/** Reflects particles off an oriented 2D collision plane relative to the emitter origin. */
export class BouncePlaneBehavior extends VfxBehaviorDef {
  readonly id = 'bounce_plane'
  readonly label = 'Bounce Plane'
  readonly group = 'Forces'
  readonly icon = 'CornerDownRight'
  readonly description = 'Bounces particles off a floor or wall plane relative to the origin with restitution & friction'
  readonly order = 25
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'vec2', id: 'offset', label: 'Plane Offset', labels: ['X', 'Y'], min: -400, max: 400, step: 4, unit: 'px', default: [0, 80] },
    { kind: 'vec2', id: 'normal', label: 'Plane Normal', labels: ['X', 'Y'], min: -1, max: 1, step: 0.1, default: [0, -1] },
    { kind: 'number', id: 'restitution', label: 'Bounciness', min: 0, max: 1.2, step: 0.05, default: 0.6 },
    { kind: 'number', id: 'friction', label: 'Friction', min: 0, max: 1, step: 0.05, default: 0.85 }
  ]
  readonly defaultParams = { offset: [0, 80], normal: [0, -1], restitution: 0.6, friction: 0.85 }

  apply(p: ParticleState, _dt: number, params: Record<string, unknown>, ctx?: BehaviorStepContext): void {
    const scale = ctx?.scale ?? 1
    const off = Array.isArray(params.offset) ? params.offset : [0, 80]
    const nRaw = Array.isArray(params.normal) ? params.normal : [0, -1]
    const px = (ctx?.origin.x ?? 0) + (typeof off[0] === 'number' ? off[0] : 0) * scale
    const py = (ctx?.origin.y ?? 0) + (typeof off[1] === 'number' ? off[1] : 80) * scale
    let nx = typeof nRaw[0] === 'number' ? nRaw[0] : 0
    let ny = typeof nRaw[1] === 'number' ? nRaw[1] : -1
    const len = Math.hypot(nx, ny)
    if (len < 0.0001) return
    nx /= len
    ny /= len

    const signedDist = (p.x - px) * nx + (p.y - py) * ny
    if (signedDist >= 0) return

    // Push back to plane surface
    p.x -= signedDist * nx
    p.y -= signedDist * ny

    const vn = p.vx * nx + p.vy * ny
    if (vn >= 0) return

    const restitution = typeof params.restitution === 'number' ? Math.max(0, params.restitution) : 0.6
    const friction = typeof params.friction === 'number' ? Math.max(0, Math.min(1, params.friction)) : 0.85
    const tx = -ny
    const ty = nx
    const vt = (p.vx * tx + p.vy * ty) * friction
    const nextVn = -vn * restitution
    p.vx = tx * vt + nx * nextVn
    p.vy = ty * vt + ny * nextVn
  }
}

registerParticleBehavior(new BouncePlaneBehavior(), 'builtin')
