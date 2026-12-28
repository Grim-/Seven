import { Container } from 'pixi.js'
import { isVfxPrefabLooping, type VfxEventGraph, type VfxLayerDef, type VfxPrefab, type VfxSubEmitterRef } from '@shared/vfx'
import '@shared/vfx/behaviors'
import '@shared/vfx/shapes'
import { VfxEventRouter } from '@shared/vfx/runtime/eventRouter'
import { resolveLayerFactory, type LayerRuntime } from './layers'
import { resolveMotionDriver, type Point2D } from '@shared/vfx/motion'
import { ParticlePool } from './ParticlePool'
import { readVfxThemePalette, type ResolvedVfxPalette } from './themePalette'
import { noteFailure } from '../store/problems'
import type { MotionDriver, MotionStepInput } from '@shared/vfx/motion/registry'

/**
 * Layer runtimes, behaviours, spawn shapes and motion can come from extensions and run every frame: one that
 * fails is reported once (per kind) and left out, and every other layer and effect keeps playing.
 */
const reportedFailures = new Set<string>()
function reportOnce(key: string, what: string, err: unknown): void {
  if (reportedFailures.has(key)) return
  reportedFailures.add(key)
  noteFailure('vfx', what)(err)
}

/** Where a motion path puts the effect, or null (and reported once) when its code fails. */
function motionAt(driver: MotionDriver, input: MotionStepInput): Point2D | null {
  try {
    return driver.evaluate(input)
  } catch (err) {
    reportOnce(`motion:${driver.kind}`, `The "${driver.label}" motion failed; the effect stays where it is`, err)
    return null
  }
}

export interface VfxPlayContext {
  origin: Point2D
  target?: Point2D
  anchor?: () => Point2D | null
  scale?: number
  intensity?: number
  /** Optional entity/actor/buff ID owning this VFX instance so gameplay events (`onHit`, etc.) can target it. */
  ownerId?: string
  /** Optional subscriber tags (e.g. ['actor:player', 'buff:flame_aura']) for event routing. */
  tags?: string[]
  onImpact?: () => void
  onComplete?: () => void
}

export interface VfxDispatchOptions {
  handleId?: number
  ownerId?: string
  tag?: string
  pos?: Point2D
}

export interface VfxEngineStats {
  activeParticles: number
  pooledParticles: number
  activeInstances: number
  maxParticles: number
}

interface ActiveLayerSlot {
  def: VfxLayerDef
  runtime: LayerRuntime
  activatedAtMs: number
  emitting: boolean
  finished: boolean
  /** Pinned trigger origin when started by a point-in-time event (e.g. Impact or Delay). */
  anchorPos: Point2D | null
}

interface ActiveVfxInstance {
  id: number
  prefab: VfxPrefab
  container: Container
  router: VfxEventRouter
  layersById: Map<string, VfxLayerDef>
  subsById: Map<string, VfxSubEmitterRef>
  activeSlots: ActiveLayerSlot[]
  origin: Point2D
  currentPos: Point2D
  target: Point2D | null
  anchor: (() => Point2D | null) | null
  scale: number
  intensity: number
  effScale: number
  effIntensity: number
  ownerId: string | null
  tags: readonly string[]
  depth: number
  elapsedMs: number
  travelDurationMs: number
  stopped: boolean
  impactFired: boolean
  travelTickMs: number
  failsafeMs: number
  onImpact: (() => void) | null
  onComplete: (() => void) | null
}

const DEFAULT_MAX_PARTICLES = 2500
const DEFAULT_MAX_INSTANCES = 64
const DEFAULT_MAX_SUB_DEPTH = 3
const MAX_SUB_EMITTERS_PER_FRAME = 16
const MAX_SLOTS_PER_LAYER = 16
const MAX_DT_SEC = 0.05
const TRAVEL_TICK_INTERVAL_MS = 120

const LEGACY_EVENT_ALIASES: Record<string, string> = {
  onSpawn: 'start',
  onImpact: 'impact',
  onTravel: 'travel',
  onEnd: 'stop'
}

/** Synthesizes an event graph for any programmatic VfxPrefab that did not come from `runVfxGraph`. */
function eventGraphOf(prefab: VfxPrefab): VfxEventGraph {
  if (prefab.eventGraph) return prefab.eventGraph
  const edges: VfxEventGraph['edges'] = []
  const rootId = 'root'
  for (const layer of prefab.layers) {
    if (layer.enabled === false || layer.detached) continue
    if (layer.afterLayerId) {
      edges.push({ fromNodeId: layer.afterLayerId, fromPort: 'onEnd', toNodeId: layer.id, toPort: 'start' })
    } else {
      const trig = LEGACY_EVENT_ALIASES[layer.triggerEvent ?? 'onSpawn'] ?? (layer.triggerEvent || 'start')
      edges.push({ fromNodeId: rootId, fromPort: trig, toNodeId: layer.id, toPort: 'start' })
    }
  }
  for (const sub of prefab.subEmitters ?? []) {
    if (sub.detached) continue
    if (sub.sourceLayerId) {
      edges.push({ fromNodeId: sub.sourceLayerId, fromPort: sub.event, toNodeId: sub.id, toPort: 'start' })
    } else {
      const trig = LEGACY_EVENT_ALIASES[sub.event] ?? sub.event
      edges.push({ fromNodeId: rootId, fromPort: trig, toNodeId: sub.id, toPort: 'start' })
    }
  }
  return { rootId, events: [...(prefab.events ?? [])], flowNodes: [], edges }
}

/**
 * Memory-safe PixiJS v8 VFX runtime orchestrator.
 * Guarantees:
 * - Zero-allocation pooled particles (`ParticlePool`) capped at `maxParticles`
 * - Compiled event-graph execution (`VfxEventRouter`) with per-layer One-Shot / Looping lifecycles
 * - Hard caps on active instances (`maxInstances`), recursion depth (`maxSubDepth`), and per-frame fan-out
 * - DT clamp (`<= 50ms`) so tab resumes never spike
 * - Strict TTL + failsafe auto-disposal, nulling external callbacks on completion
 */
export class VfxEngine {
  readonly root = new Container()
  readonly pool: ParticlePool
  private readonly instances: ActiveVfxInstance[] = []
  private readonly maxInstances: number
  private readonly maxSubDepth: number
  private readonly resolvePrefab: (id: string) => VfxPrefab | null
  private palette: ResolvedVfxPalette
  private nextId = 1
  private viewportWidth = 800
  private viewportHeight = 450
  private subSpawnsThisFrame = 0
  private disposed = false

  constructor(opts: {
    resolvePrefab: (id: string) => VfxPrefab | null
    maxParticles?: number
    maxInstances?: number
    maxSubDepth?: number
  }) {
    this.resolvePrefab = opts.resolvePrefab
    this.pool = new ParticlePool(opts.maxParticles ?? DEFAULT_MAX_PARTICLES)
    this.maxInstances = opts.maxInstances ?? DEFAULT_MAX_INSTANCES
    this.maxSubDepth = opts.maxSubDepth ?? DEFAULT_MAX_SUB_DEPTH
    this.palette = readVfxThemePalette()
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width)
    this.viewportHeight = Math.max(1, height)
  }

  refreshTheme(): void {
    this.palette = readVfxThemePalette()
  }

  hasActiveWork(): boolean {
    return this.instances.length > 0 || this.pool.activeCount > 0
  }

  getStats(): VfxEngineStats {
    return {
      activeParticles: this.pool.activeCount,
      pooledParticles: this.pool.pooledCount,
      activeInstances: this.instances.length,
      maxParticles: this.pool.maxParticles
    }
  }

  play(prefab: VfxPrefab, ctx: VfxPlayContext, depth = 0): number | null {
    if (this.disposed) return null
    if (depth >= this.maxSubDepth) return null
    if (this.instances.length >= this.maxInstances) {
      const victim = this.instances.find((inst) => !isVfxPrefabLooping(inst.prefab))
      if (!victim) return null
      this.destroyInstance(victim)
    }

    const id = this.nextId++
    const container = new Container()
    this.root.addChild(container)

    const scale = ctx.scale ?? 1
    const intensity = ctx.intensity ?? 1
    const origin = { x: ctx.origin.x, y: ctx.origin.y }
    const target = ctx.target
      ? { x: ctx.target.x, y: ctx.target.y }
      : prefab.space === 'projectile'
        ? { x: origin.x + 260 * scale, y: origin.y - 30 * scale }
        : null

    let travelDurationMs = prefab.durationMs > 0 ? prefab.durationMs : 500
    if (target && prefab.motion?.speed && prefab.motion.speed > 0 && prefab.durationMs <= 0) {
      const dist = Math.hypot(target.x - origin.x, target.y - origin.y)
      travelDurationMs = Math.max(120, (dist / prefab.motion.speed) * 1000)
    }

    const looping = isVfxPrefabLooping(prefab)
    const maxLayerLife = prefab.layers.reduce(
      (acc, l) => Math.max(acc, (l.durationMs ?? 0) + (l.lifeMaxMs ?? 1200)),
      1200
    )
    const failsafeMs = looping
      ? Number.POSITIVE_INFINITY
      : Math.max(travelDurationMs, prefab.durationMs, maxLayerLife) + 12000

    const screenFactor =
      prefab.space === 'screen'
        ? Math.max(0.65, Math.min(2.1, Math.sqrt((this.viewportWidth * this.viewportHeight) / (800 * 450))))
        : 1
    const effScale = scale * screenFactor
    const effIntensity = intensity * Math.max(0.75, Math.min(2.0, screenFactor))

    const layersById = new Map<string, VfxLayerDef>()
    for (const l of prefab.layers) {
      if (l.enabled !== false && !l.detached) layersById.set(l.id, l)
    }
    const subsById = new Map<string, VfxSubEmitterRef>()
    for (const s of prefab.subEmitters ?? []) {
      if (!s.detached) subsById.set(s.id, s)
    }

    const compiledGraph = eventGraphOf(prefab)

    const instance: ActiveVfxInstance = {
      id,
      prefab,
      container,
      router: null as unknown as VfxEventRouter,
      layersById,
      subsById,
      activeSlots: [],
      origin,
      currentPos: { x: origin.x, y: origin.y },
      target,
      anchor: ctx.anchor ?? null,
      scale,
      intensity,
      effScale,
      effIntensity,
      ownerId: ctx.ownerId ?? null,
      tags: ctx.tags ?? [],
      depth,
      elapsedMs: 0,
      travelDurationMs,
      stopped: false,
      impactFired: false,
      travelTickMs: 0,
      failsafeMs,
      onImpact: ctx.onImpact ?? null,
      onComplete: ctx.onComplete ?? null
    }

    instance.router = new VfxEventRouter(compiledGraph, {
      onTargetEvent: (nodeId, port, pos) => this.handleTargetEvent(instance, nodeId, port, pos),
      onHopLimitExceeded: () =>
        reportOnce(
          `vfx:hops:${prefab.id}`,
          `VFX "${prefab.name}" exceeded the per-frame event limit (check for an infinite event cycle)`,
          new Error('Per-frame event hop limit exceeded')
        )
    })

    this.instances.push(instance)
    instance.router.beginFrame()
    instance.router.emitRoot('start', instance.currentPos)

    // Optional warmup pre-simulation (e.g. steady rain or torches immediately full on frame 1)
    if (prefab.warmupMs && prefab.warmupMs > 0) {
      const steps = Math.min(80, Math.ceil(prefab.warmupMs / 50))
      const stepDt = prefab.warmupMs / 1000 / steps
      for (let i = 0; i < steps; i += 1) {
        this.stepInstance(instance, stepDt)
      }
    }

    return id
  }

  stop(handleId: number, immediate = false): void {
    const inst = this.instances.find((x) => x.id === handleId)
    if (!inst) return
    if (immediate) {
      this.destroyInstance(inst)
      return
    }
    inst.stopped = true
    inst.router.beginFrame()
    inst.router.emitRoot('stop', inst.currentPos)
    inst.router.cancelAll()
    for (const slot of inst.activeSlots) {
      slot.emitting = false
    }
    inst.failsafeMs = Math.min(inst.failsafeMs, inst.elapsedMs + 5000)
  }

  setInstanceIntensity(handleId: number, intensity: number): void {
    const inst = this.instances.find((x) => x.id === handleId)
    if (inst) inst.intensity = Math.max(0.05, intensity)
  }

  setInstanceScale(handleId: number, scale: number): void {
    const inst = this.instances.find((x) => x.id === handleId)
    if (inst) inst.scale = Math.max(0.05, scale)
  }

  /**
   * Dispatches a named event (`'start'`, `'stop'`, `'impact'`, `'onHit'`, etc.) to matching
   * live VFX instances through their compiled event router.
   */
  dispatchEvent(eventName: string, opts?: VfxDispatchOptions): number {
    if (this.disposed || !eventName) return 0
    const normalized = LEGACY_EVENT_ALIASES[eventName] ?? eventName
    let triggered = 0
    for (const inst of this.instances) {
      if (opts?.handleId !== undefined && inst.id !== opts.handleId) continue
      if (opts?.ownerId !== undefined && inst.ownerId !== opts.ownerId) continue
      if (opts?.tag !== undefined && !inst.tags.includes(opts.tag)) continue

      const pos = opts?.pos ? { x: opts.pos.x, y: opts.pos.y } : { x: inst.currentPos.x, y: inst.currentPos.y }
      if (normalized === 'stop') {
        this.stop(inst.id, false)
        triggered += 1
        continue
      }
      inst.router.beginFrame()
      inst.router.emitRoot(normalized, pos)
      triggered += 1
    }
    return triggered
  }

  private handleTargetEvent(inst: ActiveVfxInstance, nodeId: string, port: string, pos: Point2D): void {
    const layerDef = inst.layersById.get(nodeId)
    if (layerDef) {
      if (port === 'start') {
        this.startLayer(inst, layerDef, pos)
      } else if (port === 'stop') {
        this.stopLayer(inst, nodeId)
      }
      return
    }
    const sub = inst.subsById.get(nodeId)
    if (sub && port === 'start') {
      this.spawnSubEmitter(inst, sub, pos)
    }
  }

  private startLayer(inst: ActiveVfxInstance, layerDef: VfxLayerDef, pos: Point2D): void {
    const existingForLayer = inst.activeSlots.filter((s) => s.def.id === layerDef.id)
    // If looping and already running, keep it running cleanly rather than stacking duplicates
    if (layerDef.playMode === 'looping' && existingForLayer.some((s) => s.emitting)) return
    if (existingForLayer.length >= MAX_SLOTS_PER_LAYER) {
      const oldest = existingForLayer[0]
      this.disposeLayer(oldest)
      const idx = inst.activeSlots.indexOf(oldest)
      if (idx >= 0) inst.activeSlots.splice(idx, 1)
    }
    const followsInstance = !inst.impactFired && pos.x === inst.currentPos.x && pos.y === inst.currentPos.y
    const slot = this.createLayerSlot(inst, layerDef, followsInstance ? null : { x: pos.x, y: pos.y })
    if (!slot) return
    inst.activeSlots.push(slot)
    inst.router.emit(layerDef.id, 'onStart', pos)
  }

  private stopLayer(inst: ActiveVfxInstance, layerId: string): void {
    for (const slot of inst.activeSlots) {
      if (slot.def.id === layerId) slot.emitting = false
    }
  }

  private createLayerSlot(inst: ActiveVfxInstance, layerDef: VfxLayerDef, anchorPos: Point2D | null): ActiveLayerSlot | null {
    const factory = resolveLayerFactory(layerDef.kind)
    if (!factory) return null
    const layerId = layerDef.id
    let runtime: LayerRuntime
    try {
      runtime = factory.create(layerDef, {
        parent: inst.container,
        pool: this.pool,
        palette: this.palette,
        viewportWidth: this.viewportWidth,
        viewportHeight: this.viewportHeight,
        scale: inst.effScale,
        intensity: inst.effIntensity,
        onParticleDeath: (deathPos) => inst.router.emit(layerId, 'onParticleDeath', deathPos)
      })
    } catch (err) {
      reportOnce(`layer:${layerDef.kind}`, `A "${layerDef.kind}" layer could not start; it is left out`, err)
      return null
    }
    return {
      def: layerDef,
      runtime,
      activatedAtMs: inst.elapsedMs,
      emitting: true,
      finished: false,
      anchorPos
    }
  }

  clear(): void {
    for (let i = this.instances.length - 1; i >= 0; i -= 1) {
      this.destroyInstance(this.instances[i])
    }
  }

  step(rawDtSec: number): void {
    if (this.disposed) return
    const dt = Math.min(MAX_DT_SEC, Math.max(0.001, rawDtSec))
    this.subSpawnsThisFrame = 0

    for (let i = this.instances.length - 1; i >= 0; i -= 1) {
      const inst = this.instances[i]
      if (!inst) continue
      const done = this.stepInstance(inst, dt)
      if (done) {
        this.destroyInstance(inst)
      }
    }
  }

  private stepInstance(inst: ActiveVfxInstance, dt: number): boolean {
    const dtMs = dt * 1000
    inst.elapsedMs += dtMs
    inst.router.beginFrame()

    // 1. Update root position (anchor or projectile MotionDriver)
    if (inst.anchor) {
      const anchored = inst.anchor()
      if (anchored) {
        inst.origin.x = anchored.x
        inst.origin.y = anchored.y
        inst.currentPos.x = anchored.x
        inst.currentPos.y = anchored.y
      }
    } else if (inst.target && inst.prefab.motion) {
      const driver = resolveMotionDriver(inst.prefab.motion.kind)
      const progress = Math.min(1, inst.elapsedMs / Math.max(1, inst.travelDurationMs))
      const next = driver
        ? motionAt(driver, {
            origin: inst.origin,
            target: inst.target,
            progress,
            elapsedSec: inst.elapsedMs * 0.001,
            config: inst.prefab.motion
          })
        : null
      if (next) {
        inst.currentPos.x = next.x
        inst.currentPos.y = next.y
      }
      if (!inst.impactFired && !inst.stopped) {
        inst.travelTickMs += dtMs
        if (inst.travelTickMs >= TRAVEL_TICK_INTERVAL_MS) {
          inst.travelTickMs -= TRAVEL_TICK_INTERVAL_MS
          inst.router.emitRoot('travel', inst.currentPos)
        }
      }
      if (progress >= 1 && !inst.impactFired) {
        inst.impactFired = true
        for (const slot of inst.activeSlots) slot.emitting = false
        inst.failsafeMs = Math.min(inst.failsafeMs, inst.elapsedMs + 3500)
        inst.onImpact?.()
        inst.onImpact = null
        inst.router.emitRoot('impact', inst.target)
      }
    } else if (inst.prefab.motion) {
      const driver = resolveMotionDriver(inst.prefab.motion.kind)
      const next = driver?.inPlace
        ? motionAt(driver, {
            origin: inst.origin,
            target: inst.origin,
            progress: 0,
            elapsedSec: inst.elapsedMs * 0.001,
            config: inst.prefab.motion
          })
        : null
      if (next) {
        inst.currentPos.x = next.x
        inst.currentPos.y = next.y
      }
    } else if (inst.target && !inst.impactFired && inst.elapsedMs >= inst.travelDurationMs) {
      inst.impactFired = true
      for (const slot of inst.activeSlots) slot.emitting = false
      inst.failsafeMs = Math.min(inst.failsafeMs, inst.elapsedMs + 3500)
      inst.onImpact?.()
      inst.onImpact = null
      inst.router.emitRoot('impact', inst.target)
    }

    // 2. Advance pending flow-node timers (Delay, Repeat, Sequence)
    inst.router.step(dtMs)

    // 3. Step all active layer slots & fire On End when one-shot/stopped slots finish draining
    let anyAlive = false
    for (let li = inst.activeSlots.length - 1; li >= 0; li -= 1) {
      const slot = inst.activeSlots[li]
      const localElapsed = Math.max(0, inst.elapsedMs - slot.activatedAtMs)
      const isLooping = slot.def.playMode === 'looping'
      const startDelay = slot.def.startDelayMs ?? 0
      const layerDur = slot.def.durationMs ?? 0

      // Determine whether this slot should still emit on this frame
      if (slot.emitting && !isLooping) {
        if (layerDur > 0 && localElapsed >= startDelay + layerDur) {
          slot.emitting = false
        } else if (layerDur <= 0 && slot.def.kind === 'particle_emitter') {
          const rate = slot.def.ratePerSec ?? 0
          const lastBurstMs = (slot.def.bursts ?? []).reduce((m, b) => Math.max(m, b.timeMs), 0)
          // Burst-only one-shot stops emitting right after its final burst; rate-only one-shot uses a 1s default window
          const stopAt = rate <= 0 ? startDelay + lastBurstMs + 16 : startDelay + 1000
          if (localElapsed >= stopAt) slot.emitting = false
        } else if (layerDur <= 0 && (slot.def.kind === 'light_glow' || slot.def.kind === 'ribbon_trail')) {
          if (localElapsed >= startDelay + 600) slot.emitting = false
        }
      }

      const basePos = slot.anchorPos ?? inst.currentPos
      const off = slot.def.offset
      const pos = off ? { x: basePos.x + off[0] * inst.scale, y: basePos.y + off[1] * inst.scale } : basePos

      let alive: boolean
      try {
        slot.runtime.update({
          dt,
          elapsedMs: localElapsed,
          emitting: slot.emitting,
          origin: pos,
          target: inst.target ?? undefined,
          viewportWidth: this.viewportWidth,
          viewportHeight: this.viewportHeight,
          scale: inst.scale,
          intensity: inst.intensity,
          palette: this.palette
        })
        alive = slot.runtime.hasAliveWork()
      } catch (err) {
        reportOnce(`layer:${slot.def.kind}`, `A "${slot.def.kind}" layer failed while playing and was stopped`, err)
        this.disposeLayer(slot)
        inst.activeSlots.splice(li, 1)
        continue
      }

      if (alive || slot.emitting) {
        anyAlive = true
      } else if (!slot.finished) {
        slot.finished = true
        this.disposeLayer(slot)
        inst.activeSlots.splice(li, 1)
        inst.router.emit(slot.def.id, 'onEnd', pos)
      }
    }

    // 4. Instance completes when no layers are alive/emitting AND no flow timers are pending (or failsafe hit)
    const pendingFlow = inst.router.hasPendingWork()
    if ((!anyAlive && !pendingFlow && inst.activeSlots.length === 0) || inst.elapsedMs >= inst.failsafeMs) {
      return true
    }
    return false
  }

  private spawnSubEmitter(parent: ActiveVfxInstance, sub: VfxSubEmitterRef, pos: Point2D): void {
    if (parent.depth + 1 >= this.maxSubDepth) return
    if (this.subSpawnsThisFrame >= MAX_SUB_EMITTERS_PER_FRAME) return
    if (sub.chance !== undefined && Math.random() > sub.chance) return
    const childPrefab = this.resolvePrefab(sub.prefabId)
    if (!childPrefab) return
    this.subSpawnsThisFrame += 1
    this.play(
      childPrefab,
      {
        origin: { x: pos.x, y: pos.y },
        scale: parent.scale * (sub.scale ?? 1),
        intensity: parent.intensity,
        onComplete: () => {
          if (!this.disposed && this.instances.includes(parent)) {
            parent.router.beginFrame()
            parent.router.emit(sub.id, 'onEnd', pos)
          }
        }
      },
      parent.depth + 1
    )
  }

  /** Lets go of a layer; a dispose that fails is reported, and its display objects still go with the instance. */
  private disposeLayer(slot: ActiveLayerSlot): void {
    try {
      slot.runtime.dispose()
    } catch (err) {
      reportOnce(`dispose:${slot.def.kind}`, `A "${slot.def.kind}" layer could not be cleaned up`, err)
    }
  }

  private destroyInstance(inst: ActiveVfxInstance): void {
    const idx = this.instances.indexOf(inst)
    if (idx >= 0) this.instances.splice(idx, 1)
    inst.router.cancelAll()
    for (const slot of inst.activeSlots) this.disposeLayer(slot)
    inst.activeSlots.length = 0
    inst.container.removeFromParent()
    inst.container.destroy({ children: true, texture: false, textureSource: false })
    const onDone = inst.onComplete
    inst.onImpact = null
    inst.onComplete = null
    inst.anchor = null
    onDone?.()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.clear()
    this.pool.clear()
    this.root.removeFromParent()
    this.root.destroy({ children: true, texture: false, textureSource: false })
  }
}
