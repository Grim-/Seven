/** When something starts: an event (`onSpawn`, `onImpact`, a custom one), a layer's own when `layerId` is set (its `onEnd`, `onParticleDeath`). */
export interface TriggerRef {
  event: string
  layerId?: string
}

/** A burst: `count` particles at once, `timeMs` after the layer starts. */
export interface BurstRef {
  timeMs: number
  count: number
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Stored bursts read back: entries with a finite time and count. */
export const burstsOf = (raw: unknown): BurstRef[] | null =>
  Array.isArray(raw)
    ? raw.filter(isObj).flatMap((b) => (Number.isFinite(b.timeMs) && Number.isFinite(b.count) ? [{ timeMs: Number(b.timeMs), count: Number(b.count) }] : []))
    : null

/** A particle behaviour by its registered kind, with its settings (or a composite list of behaviors). */
export interface BehaviorRef {
  kind: string
  params: Record<string, unknown>
  /** When set, expands into multiple behaviors in order (used by Combine Behaviors). */
  behaviors?: BehaviorRef[]
}

/** A composable VFX spawn shape configuration. */
export interface VfxShapeRef {
  kind: string
  params: Record<string, unknown>
}

/** A composable VFX motion driver configuration. */
export interface VfxMotionRef {
  kind: string
  params: Record<string, unknown>
}
