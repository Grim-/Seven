import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { VfxEventRouter } from '../src/shared/vfx/runtime/eventRouter'
import { computeSpawnVelocity, stepParticlePhysics } from '../src/shared/vfx/runtime/particleStep'
import type { ParticleState } from '../src/shared/vfx/particle'
import { isVfxPrefabLooping, type VfxEventGraph, type VfxPrefab } from '../src/shared/vfx/types'
import { evaluateGraph, inlineKey } from '../src/shared/graphTypes'
import '../src/shared/graphTypes/defs/numbers'
import '../src/shared/vfx/nodes/defs/noise/NoiseNodes'
import { vfxNodeRegistry } from '../src/shared/extensions/vfx/nodes'
import { VFX_GRAPH_KIND } from '../src/shared/vfx/graph/kind'

function makeParticle(overrides: Partial<ParticleState> = {}): ParticleState {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 10,
    baseSize: 10,
    rotation: 0,
    spinRad: 0,
    ageMs: 0,
    maxLifeMs: 1000,
    alpha: 1,
    tint: 0xffffff,
    seed: 1,
    ...overrides
  }
}

describe('VfxEventRouter — Event-Driven Graph & Flow Control', () => {
  it('routes Root [Start] -> Looping + OneShot, and PS1 [On End] -> [Start] PS2', () => {
    const events: string[] = []
    const graph: VfxEventGraph = {
      rootId: 'root',
      events: [],
      flowNodes: [],
      edges: [
        { fromNodeId: 'root', fromPort: 'start', toNodeId: 'ps_loop', toPort: 'start' },
        { fromNodeId: 'root', fromPort: 'start', toNodeId: 'ps_one', toPort: 'start' },
        { fromNodeId: 'ps_one', fromPort: 'onEnd', toNodeId: 'ps_two', toPort: 'start' },
        { fromNodeId: 'root', fromPort: 'stop', toNodeId: 'ps_loop', toPort: 'stop' }
      ]
    }
    const router = new VfxEventRouter(graph, {
      onTargetEvent: (nodeId, port) => events.push(`${nodeId}.${port}`)
    })

    router.beginFrame()
    router.emitRoot('start', { x: 10, y: 20 })
    assert.deepEqual(events, ['ps_loop.start', 'ps_one.start'])

    // PS1 finishes -> chains into PS2
    router.beginFrame()
    router.emit('ps_one', 'onEnd', { x: 10, y: 20 })
    assert.deepEqual(events, ['ps_loop.start', 'ps_one.start', 'ps_two.start'])

    // Root Stop -> stops looping layer
    router.beginFrame()
    router.emitRoot('stop', { x: 10, y: 20 })
    assert.deepEqual(events, ['ps_loop.start', 'ps_one.start', 'ps_two.start', 'ps_loop.stop'])
  })

  it('delays events with preserved coordinates and cancels cleanly on Cancel/Stop', () => {
    const fired: { nodeId: string; x: number; y: number }[] = []
    const graph: VfxEventGraph = {
      rootId: 'root',
      events: [],
      flowNodes: [{ id: 'wait', kind: 'vfx_delay', params: { durationMs: 250, jitterMs: 0 } }],
      edges: [
        { fromNodeId: 'root', fromPort: 'impact', toNodeId: 'wait', toPort: 'in' },
        { fromNodeId: 'root', fromPort: 'stop', toNodeId: 'wait', toPort: 'cancel' },
        { fromNodeId: 'wait', fromPort: 'out', toNodeId: 'blast', toPort: 'start' }
      ]
    }
    const router = new VfxEventRouter(graph, {
      onTargetEvent: (nodeId, _port, pos) => fired.push({ nodeId, x: pos.x, y: pos.y })
    })

    router.beginFrame()
    router.emitRoot('impact', { x: 123, y: 456 })
    assert.equal(fired.length, 0)
    assert.equal(router.hasPendingWork(), true)

    router.beginFrame()
    router.step(200)
    assert.equal(fired.length, 0)

    router.beginFrame()
    router.step(60)
    assert.deepEqual(fired, [{ nodeId: 'blast', x: 123, y: 456 }])
    assert.equal(router.hasPendingWork(), false)

    // Cancel before timer expires
    router.beginFrame()
    router.emitRoot('impact', { x: 50, y: 50 })
    router.emitRoot('stop', { x: 0, y: 0 })
    router.step(500)
    assert.equal(fired.length, 1)
  })

  it('executes Repeat (count + interval + done), Sequence (stagger), Chance, and Cooldown', () => {
    const log: string[] = []
    const graph: VfxEventGraph = {
      rootId: 'root',
      events: [],
      flowNodes: [
        { id: 'rep', kind: 'vfx_repeat', params: { count: 3, intervalMs: 100, immediate: true } },
        { id: 'seq', kind: 'vfx_sequence', params: { steps: 3, staggerMs: 50 } },
        { id: 'gate', kind: 'vfx_chance', params: { chance: 0.5 } },
        { id: 'cd', kind: 'vfx_cooldown', params: { cooldownMs: 100 } }
      ],
      edges: [
        { fromNodeId: 'root', fromPort: 'start', toNodeId: 'rep', toPort: 'start' },
        { fromNodeId: 'rep', fromPort: 'tick', toNodeId: 't_tick', toPort: 'start' },
        { fromNodeId: 'rep', fromPort: 'done', toNodeId: 'seq', toPort: 'in' },
        { fromNodeId: 'seq', fromPort: 'step1', toNodeId: 's1', toPort: 'start' },
        { fromNodeId: 'seq', fromPort: 'step2', toNodeId: 's2', toPort: 'start' },
        { fromNodeId: 'seq', fromPort: 'step3', toNodeId: 'gate', toPort: 'in' },
        { fromNodeId: 'gate', fromPort: 'pass', toNodeId: 'cd', toPort: 'in' },
        { fromNodeId: 'cd', fromPort: 'out', toNodeId: 'final', toPort: 'start' }
      ]
    }
    const router = new VfxEventRouter(graph, {
      random: () => 0.2,
      onTargetEvent: (nodeId) => log.push(nodeId)
    })

    router.beginFrame()
    router.emitRoot('start', { x: 0, y: 0 })
    assert.deepEqual(log, ['t_tick'])

    // Advance 300ms in 50ms steps: ticks at 100ms, 200ms (+done -> s1), s2 at 250ms, s3 -> gate.pass -> cd.out -> final at 300ms
    for (let i = 0; i < 6; i++) {
      router.beginFrame()
      router.step(50)
    }
    assert.deepEqual(log, ['t_tick', 't_tick', 't_tick', 's1', 's2', 'final'])
  })

  it('halts runaway synchronous event cycles at MAX_EVENT_HOPS_PER_FRAME', () => {
    let warned = false
    const graph: VfxEventGraph = {
      rootId: 'root',
      events: [],
      flowNodes: [{ id: 'd0', kind: 'vfx_delay', params: { durationMs: 0 } }],
      edges: [
        { fromNodeId: 'root', fromPort: 'start', toNodeId: 'd0', toPort: 'in' },
        { fromNodeId: 'd0', fromPort: 'out', toNodeId: 'd0', toPort: 'in' }
      ]
    }
    const router = new VfxEventRouter(graph, {
      onTargetEvent: () => {},
      onHopLimitExceeded: () => {
        warned = true
      }
    })
    router.beginFrame()
    router.emitRoot('start', { x: 0, y: 0 })
    assert.equal(warned, true)
  })
})

describe('Particle Vector2 Physics & Projectile Lifecycle', () => {
  it('computes Vector2 velocity + velocityRandom and steps gravity, wind, turbulence, spin, bounceY directly', () => {
    const v = computeSpawnVelocity({ velocity: [100, -50], velocityRandom: [20, 10] }, 1, () => 1)
    assert.equal(v.vx, 120)
    assert.equal(v.vy, -40)

    const p = makeParticle({ x: 0, y: 79, vx: 0, vy: 200 })
    stepParticlePhysics(
      p,
      0.05,
      { gravity: [0, 200], drag: 0, wind: [40, 0], spinDeg: 180, bounceY: 80, bounceRestitution: 0.5 },
      [],
      { origin: { x: 0, y: 0 }, elapsedSec: 0, viewportWidth: 800, viewportHeight: 600, scale: 1 }
    )
    assert.ok(p.y <= 80.001)
    assert.ok(p.vy < 0)
    assert.ok(p.vx > 0)
    assert.notEqual(p.rotation, 0)
  })

  it('never marks projectile prefabs as infinite looping even when in-flight layers use playMode=looping', () => {
    const proj = {
      id: 'fireball',
      name: 'Fireball',
      category: 'spell',
      space: 'projectile',
      looping: false,
      durationMs: 0,
      layers: [{ id: 'trail', name: 'Trail', kind: 'ribbon_trail', playMode: 'looping' }],
      updatedAt: 0
    } as VfxPrefab
    assert.equal(isVfxPrefabLooping(proj), false)
  })
})

describe('VFX Noise & Wave Nodes', () => {
  it('evaluates Perlin/Ridged/Billow/Warped Noise, Worley Noise, and Wave into bounded Float and Vector2 outputs', async () => {
    const graph = {
      id: 'noise_test',
      name: 'Noise Test',
      nodes: [
        { id: 'n1', kind: 'vfx_noise', x: 0, y: 0, params: { mode: 'ridged', [inlineKey('position')]: [1.5, 2.5], [inlineKey('min')]: -100, [inlineKey('max')]: 100 } },
        { id: 'w1', kind: 'vfx_noise_worley', x: 0, y: 100, params: { [inlineKey('position')]: [0.8, 1.2], [inlineKey('min')]: 0, [inlineKey('max')]: 50 } },
        { id: 'osc', kind: 'vfx_wave', x: 0, y: 200, params: { shape: 'triangle', [inlineKey('phase')]: 0.25, [inlineKey('min')]: 10, [inlineKey('max')]: 20 } }
      ],
      edges: [],
      updatedAt: 0
    }
    const run = await evaluateGraph(graph, vfxNodeRegistry, VFX_GRAPH_KIND, { seed: 42 })

    const nOut = run.nodes.get('n1')?.outputs
    assert.equal(nOut?.value?.kind, 'number')
    assert.equal(nOut?.vec2?.kind, 'number')
    const nv = nOut!.value!.kind === 'number' ? Number(nOut!.value!.lanes[0]) : NaN
    assert.ok(nv >= -100 && nv <= 100)

    const wOut = run.nodes.get('w1')?.outputs
    assert.equal(wOut?.f1?.kind, 'number')
    assert.equal(wOut?.edge?.kind, 'number')
    assert.equal(wOut?.offset?.kind, 'number')

    const oOut = run.nodes.get('osc')?.outputs
    assert.equal(oOut?.value?.kind, 'number')
    const ov = oOut!.value!.kind === 'number' ? Number(oOut!.value!.lanes[0]) : NaN
    assert.ok(Math.abs(ov - 15) < 0.001)
  })
})
