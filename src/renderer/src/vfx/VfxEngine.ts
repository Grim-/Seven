import { Container } from 'pixi.js'
import type { VfxLayerDef, VfxPrefab, VfxSubEmitterRef } from '@shared/vfx'
import './behaviors'
import './shapes'
import { resolveLayerFactory, type LayerRuntime } from './layers'
import { resolveMotionDriver, type Point2D } from './motion'
import { ParticlePool } from './ParticlePool'
import { readVfxThemePalette, type ResolvedVfxPalette } from './themePalette'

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
  activated: boolean
  activatedAtMs: number
  emitting: boolean
  finished: boolean
  anchorPos: Point2D | null
  /** True for one-shot layers dynamically spawned by `dispatchEvent`, auto-disposed on finish. */
  ephemeral?: boolean
}

interface ActiveVfxInstance {
  id: number
  prefab: VfxPrefab
  container: Container
  layers: ActiveLayerSlot[]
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
  emitting: boolean
  impactFired: boolean
  endFired: boolean
  travelTimers: number[]
  failsafeMs: number
  onImpact: (() => void) | null
  onComplete: (() => void) | null
}

const DEFAULT_MAX_PARTICLES = 2500
const DEFAULT_MAX_INSTANCES = 64
const DEFAULT_MAX_SUB_DEPTH = 3
const MAX_SUB_EMITTERS_PER_FRAME = 16
const MAX_DT_SEC = 0.05

/**
 * Memory-safe PixiJS v8 VFX runtime orchestrator.
 * Guarantees:
 * - Zero-allocation pooled particles (`ParticlePool`) capped at `maxParticles`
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
      // Recycle oldest non-looping instance first if saturated
      const victim = this.instances.find((inst) => !inst.prefab.looping)
      if (!victim) return null
      this.destroyInstance(victim)
    }

    const id = this.nextId++
    const container = new Container()
    this.root.addChild(container)

    const scale = ctx.scale ?? 1
    const intensity = ctx.intensity ?? 1
    const origin = { x: ctx.origin.x, y: ctx.origin.y }
    const target = ctx.target ? { x: ctx.target.x, y: ctx.target.y } : null

    let travelDurationMs = prefab.durationMs > 0 ? prefab.durationMs : 500
    if (target && prefab.motion?.speed && prefab.motion.speed > 0 && prefab.durationMs <= 0) {
      const dist = Math.hypot(target.x - origin.x, target.y - origin.y)
      travelDurationMs = Math.max(120, (dist / prefab.motion.speed) * 1000)
    }

    const maxParticleLife = prefab.layers.reduce((acc, l) => Math.max(acc, l.lifeMaxMs ?? 1200), 1200)
    const failsafeMs = prefab.looping
      ? Number.POSITIVE_INFINITY
      : Math.max(travelDurationMs, prefab.durationMs) + maxParticleLife + 2500

    const screenFactor =
      prefab.space === 'screen'
        ? Math.max(0.65, Math.min(2.1, Math.sqrt((this.viewportWidth * this.viewportHeight) / (800 * 450))))
        : 1
    const effScale = scale * screenFactor
    const effIntensity = intensity * Math.max(0.75, Math.min(2.0, screenFactor))

    const instance: ActiveVfxInstance = {
      id,
      prefab,
      container,
      layers: [],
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
      emitting: true,
      impactFired: false,
      endFired: false,
      travelTimers: (prefab.subEmitters ?? []).map(() => 0),
      failsafeMs,
      onImpact: ctx.onImpact ?? null,
      onComplete: ctx.onComplete ?? null
    }

    for (const layerDef of prefab.layers) {
      if (layerDef.enabled === false || layerDef.detached) continue
      const trig = layerDef.triggerEvent
      // Custom gameplay events (anything outside built-in lifecycle) are spawned on demand via `dispatchEvent`
      const isCustomEvent = Boolean(trig && trig !== 'onSpawn' && trig !== 'onTravel' && trig !== 'onImpact' && trig !== 'onEnd')
      if (isCustomEvent) continue
      const immediate = !layerDef.afterLayerId && (!trig || trig === 'onSpawn' || trig === 'onTravel')
      const slot = this.createLayerSlot(instance, layerDef, immediate, null, false)
      if (slot) instance.layers.push(slot)
    }

    this.instances.push(instance)
    this.fireSubEmitters(instance, 'onSpawn', instance.currentPos)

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
    inst.emitting = false
    inst.failsafeMs = inst.elapsedMs + 5000
  }

  setInstanceIntensity(handleId: number, intensity: number): void {
    const inst = this.instances.find((x) => x.id === handleId)
    if (inst) inst.intensity = Math.max(0.05, intensity)
  }

  /**
   * Dispatches a named gameplay/ECS event (e.g. `'onHit'`, `'onBlock'`, `'onCrit'`) to matching
   * live VFX instances. Re-triggers any subscribed layers as fresh ephemeral one-shot bursts
   * and fires subscribed sub-emitters without interrupting a looping aura.
   */
  dispatchEvent(eventName: string, opts?: VfxDispatchOptions): number {
    if (this.disposed || !eventName) return 0
    let triggered = 0
    for (const inst of this.instances) {
      if (opts?.handleId !== undefined && inst.id !== opts.handleId) continue
      if (opts?.ownerId !== undefined && inst.ownerId !== opts.ownerId) continue
      if (opts?.tag !== undefined && !inst.tags.includes(opts.tag)) continue

      const pos = opts?.pos ? { x: opts.pos.x, y: opts.pos.y } : { x: inst.currentPos.x, y: inst.currentPos.y }
      let hitInst = false

      for (const layerDef of inst.prefab.layers) {
        if (layerDef.enabled === false || layerDef.detached) continue
        if (layerDef.triggerEvent !== eventName) continue
        const slot = this.createLayerSlot(inst, layerDef, true, pos, true)
        if (slot) {
          inst.layers.push(slot)
          hitInst = true
        }
      }

      if (inst.prefab.subEmitters?.some((s) => !s.detached && s.event === eventName)) {
        this.fireSubEmitters(inst, eventName, pos)
        hitInst = true
      }

      if (hitInst) triggered += 1
    }
    return triggered
  }

  private createLayerSlot(
    inst: ActiveVfxInstance,
    layerDef: VfxLayerDef,
    activated: boolean,
    anchorPos: Point2D | null,
    ephemeral: boolean
  ): ActiveLayerSlot | null {
    const factory = resolveLayerFactory(layerDef.kind)
    if (!factory) return null
    const layerId = layerDef.id
    const hasDeathHook = Boolean(
      inst.prefab.subEmitters?.some(
        (s) => !s.detached && s.event === 'onParticleDeath' && (!s.sourceLayerId || s.sourceLayerId === layerId)
      )
    )
    const runtime = factory.create(layerDef, {
      parent: inst.container,
      pool: this.pool,
      palette: this.palette,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
      scale: inst.effScale,
      intensity: inst.effIntensity,
      onParticleDeath: hasDeathHook
        ? (pos) => this.fireSubEmitters(inst, 'onParticleDeath', pos, layerId)
        : undefined
    })
    return {
      def: layerDef,
      runtime,
      activated,
      activatedAtMs: activated ? inst.elapsedMs : 0,
      emitting: activated,
      finished: false,
      anchorPos,
      ephemeral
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
    inst.elapsedMs += dt * 1000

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
      if (driver) {
        const next = driver.evaluate({
          origin: inst.origin,
          target: inst.target,
          progress,
          elapsedSec: inst.elapsedMs * 0.001,
          config: inst.prefab.motion
        })
        inst.currentPos.x = next.x
        inst.currentPos.y = next.y
      }
      if (progress >= 1 && !inst.impactFired) {
        inst.impactFired = true
        inst.emitting = false
        inst.onImpact?.()
        inst.onImpact = null
        this.activateLayersForEvent(inst, 'onImpact', inst.target)
        this.fireSubEmitters(inst, 'onImpact', inst.target)
      }
    } else if (inst.prefab.motion?.kind === 'orbit') {
      const driver = resolveMotionDriver('orbit')
      if (driver) {
        const next = driver.evaluate({
          origin: inst.origin,
          target: inst.origin,
          progress: 0,
          elapsedSec: inst.elapsedMs * 0.001,
          config: inst.prefab.motion
        })
        inst.currentPos.x = next.x
        inst.currentPos.y = next.y
      }
    }

    // 2. Periodic onTravel sub-emitters
    if (inst.emitting && inst.prefab.subEmitters?.length) {
      for (let si = 0; si < inst.prefab.subEmitters.length; si += 1) {
        const sub = inst.prefab.subEmitters[si]
        if (sub.detached || sub.event !== 'onTravel') continue
        const interval = sub.intervalMs ?? 120
        inst.travelTimers[si] = (inst.travelTimers[si] ?? 0) + dt * 1000
        if (inst.travelTimers[si] >= interval) {
          inst.travelTimers[si] -= interval
          this.spawnSubEmitter(inst, sub, inst.currentPos)
        }
      }
    }

    // 3. Transition non-looping prefabs to draining once duration elapses
    if (!inst.prefab.looping && inst.prefab.durationMs > 0 && inst.elapsedMs >= inst.prefab.durationMs) {
      inst.emitting = false
      if (!inst.impactFired && inst.target) {
        inst.impactFired = true
        inst.onImpact?.()
        inst.onImpact = null
        this.activateLayersForEvent(inst, 'onImpact', inst.target)
        this.fireSubEmitters(inst, 'onImpact', inst.target)
      }
    }

    // 4. Step all activated layers & propagate layer-to-layer onEnd chains
    let anyAlive = false
    for (let li = inst.layers.length - 1; li >= 0; li -= 1) {
      const slot = inst.layers[li]
      if (!slot.activated) continue
      const localElapsed = Math.max(0, inst.elapsedMs - slot.activatedAtMs)
      const layerDur = slot.def.durationMs ?? 0
      const trig = slot.def.triggerEvent
      const isTriggerLayer = Boolean(
        slot.ephemeral || slot.def.afterLayerId || (trig && trig !== 'onSpawn' && trig !== 'onTravel')
      )
      const slotEmitting = isTriggerLayer
        ? slot.emitting && (layerDur > 0 ? localElapsed < layerDur : localElapsed < 450)
        : inst.emitting && slot.emitting
      const pos = slot.anchorPos ?? inst.currentPos
      slot.runtime.update({
        dt,
        elapsedMs: localElapsed,
        emitting: slotEmitting,
        origin: pos,
        viewportWidth: this.viewportWidth,
        viewportHeight: this.viewportHeight,
        scale: inst.scale,
        intensity: inst.intensity,
        palette: this.palette
      })
      const alive = slot.runtime.hasAliveWork()
      if (alive || slotEmitting) {
        anyAlive = true
      } else if (!slot.finished) {
        slot.finished = true
        slot.emitting = false
        this.activateChainedLayers(inst, slot.def.id, pos)
        this.fireSubEmitters(inst, 'onEnd', pos, slot.def.id)
        if (slot.ephemeral) {
          slot.runtime.dispose()
          inst.layers.splice(li, 1)
        }
      }
    }

    // 5. Check completion or failsafe ceiling
    if ((!inst.emitting && !anyAlive) || inst.elapsedMs >= inst.failsafeMs) {
      if (!inst.endFired) {
        inst.endFired = true
        const activatedEnd = this.activateLayersForEvent(inst, 'onEnd', inst.currentPos)
        this.fireSubEmitters(inst, 'onEnd', inst.currentPos)
        if (activatedEnd && inst.elapsedMs < inst.failsafeMs) {
          inst.failsafeMs = Math.max(inst.failsafeMs, inst.elapsedMs + 3000)
          return false
        }
      }
      return true
    }
    return false
  }

  private activateLayersForEvent(
    inst: ActiveVfxInstance,
    event: 'onImpact' | 'onEnd',
    pos: Point2D
  ): boolean {
    let any = false
    for (const slot of inst.layers) {
      if (slot.activated || slot.def.triggerEvent !== event) continue
      slot.activated = true
      slot.activatedAtMs = inst.elapsedMs
      slot.emitting = true
      slot.anchorPos = { x: pos.x, y: pos.y }
      any = true
    }
    return any
  }

  private activateChainedLayers(inst: ActiveVfxInstance, finishedLayerId: string, pos: Point2D): void {
    for (const slot of inst.layers) {
      if (slot.activated || slot.def.afterLayerId !== finishedLayerId) continue
      slot.activated = true
      slot.activatedAtMs = inst.elapsedMs
      slot.emitting = true
      slot.anchorPos = { x: pos.x, y: pos.y }
    }
  }

  private fireSubEmitters(
    parent: ActiveVfxInstance,
    event: VfxSubEmitterRef['event'],
    pos: Point2D,
    sourceLayerId?: string
  ): void {
    const subs = parent.prefab.subEmitters
    if (!subs?.length) return
    for (const sub of subs) {
      if (sub.detached || sub.event !== event) continue
      if (sourceLayerId) {
        if (sub.sourceLayerId && sub.sourceLayerId !== sourceLayerId) continue
        if (event === 'onEnd' && !sub.sourceLayerId) continue
      } else if (sub.sourceLayerId) {
        continue
      }
      this.spawnSubEmitter(parent, sub, pos)
    }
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
        intensity: parent.intensity
      },
      parent.depth + 1
    )
  }

  private destroyInstance(inst: ActiveVfxInstance): void {
    const idx = this.instances.indexOf(inst)
    if (idx >= 0) this.instances.splice(idx, 1)
    for (const slot of inst.layers) slot.runtime.dispose()
    inst.layers.length = 0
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
