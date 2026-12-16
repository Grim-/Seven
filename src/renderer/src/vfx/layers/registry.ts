import type { Container } from 'pixi.js'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import { buildDefaultParams, type ExtensionParamField } from '@shared/extensions/paramSchema'
import type { VfxLayerDef, VfxLayerTriggerEvent } from '@shared/vfx'
import type { GraphPort, GraphPortTone } from '../../components/nodeGraph/types'
import type { Point2D } from '../motion/registry'
import type { ParticlePool } from '../ParticlePool'
import type { ResolvedVfxPalette } from '../themePalette'

export interface LayerRuntimeContext {
  parent: Container
  pool: ParticlePool
  palette: ResolvedVfxPalette
  viewportWidth: number
  viewportHeight: number
  scale: number
  intensity: number
  onParticleDeath?: (pos: Point2D) => void
}

export interface LayerUpdateContext {
  dt: number
  elapsedMs: number
  emitting: boolean
  origin: Point2D
  viewportWidth: number
  viewportHeight: number
  scale: number
  intensity: number
  palette: ResolvedVfxPalette
}

export interface LayerRuntime {
  update(ctx: LayerUpdateContext): void
  hasAliveWork(): boolean
  dispose(): void
}

export interface LayerFactory extends RegisteredExtension {
  readonly kind: string
  readonly label: string
  readonly group?: string
  readonly icon?: string
  readonly tone?: GraphPortTone
  readonly description?: string
  readonly outputs?: readonly GraphPort[]
  readonly params?: readonly ExtensionParamField[]
  readonly defaultLayer?: Partial<VfxLayerDef>
  /** A fresh layer of this kind (the studio's Add Node). Default: id + name + `defaultLayer` + param defaults. */
  newLayer?(name?: string): VfxLayerDef
  /** One-line summary shown under the layer's node title. Default: the kind's label. */
  summarize?(layer: VfxLayerDef): string
  /** Height of the layer node's body in the graph. Default 26. */
  readonly nodeBodyHeight?: number
  /** Prefab event the layer starts on when nothing else is set. Default `onSpawn`. */
  readonly defaultTrigger?: VfxLayerTriggerEvent
  /** The layer emits particles: sprite picks and On Particle Death sub-emitters attach to it. */
  readonly emitsParticles?: boolean
  create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime
}

/**
 * Base class for drop-in VFX Layer Nodes (emitters, ribbons, lights, audio, screen fx, or custom GPU layers).
 */
export abstract class VfxLayerDefExt implements LayerFactory {
  abstract readonly id: string
  abstract readonly label: string
  readonly group: string = 'VFX Layers'
  readonly icon: string = 'Sparkles'
  readonly tone: GraphPortTone = 'accent'
  readonly description?: string
  readonly order?: number
  readonly outputs: readonly GraphPort[] = [{ id: 'onEnd', label: 'On End', tone: 'default' }]
  readonly params: readonly ExtensionParamField[] = []
  readonly defaultLayer: Partial<VfxLayerDef> = {}

  get kind(): string {
    return this.id
  }

  abstract create(def: VfxLayerDef, ctx: LayerRuntimeContext): LayerRuntime
}

export const vfxLayerRegistry = new ExtensionRegistry<LayerFactory>('vfx.layers')

export function registerLayerFactory(factory: LayerFactory, ownerId?: string): () => void {
  const normalized: LayerFactory = factory.id
    ? factory
    : Object.assign(factory, { id: factory.kind, label: factory.label || factory.kind })
  return vfxLayerRegistry.register(normalized, ownerId)
}

export function resolveLayerFactory(kind: string): LayerFactory | null {
  return vfxLayerRegistry.get(kind) ?? null
}

/** A fresh layer of `factory`'s kind (its own `newLayer`, else id + name + `defaultLayer` + param defaults). */
export function newLayerOf(factory: LayerFactory, name?: string): VfxLayerDef {
  if (factory.newLayer) return factory.newLayer(name)
  return {
    id: `layer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    name: name ?? factory.label,
    kind: factory.kind,
    enabled: true,
    ...(factory.defaultLayer ?? {}),
    ...(factory.params?.length ? { params: buildDefaultParams(factory.params) } : {})
  }
}

/** Whether `layer` emits particles (its kind says so). */
export const emitsParticles = (layer: VfxLayerDef): boolean => Boolean(resolveLayerFactory(layer.kind)?.emitsParticles)

export function listLayerKinds(): string[] {
  return vfxLayerRegistry.list().map((f) => f.kind)
}
