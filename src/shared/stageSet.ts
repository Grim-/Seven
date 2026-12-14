import { cleanStageAudioPatch, type StageAudioPatch } from './audio'
import { cleanStageCamera, type StageCamera } from './stageCamera'
import { cleanVisualEffects, type VisualEffectInstance } from './visualEffects/types'
import { cleanStageProps, type StageProp } from './game/storyboards/stageElements'
import type { WorldEntity } from './world'

/**
 * Unified visual + audio + interactive Stage authored once (typically on a `World Place`)
 * and reused across Storyboards, Play View, and Chat (both live World sessions and standalone scene dressing).
 */
export interface StageSet {
  /** Primary backdrop asset ID (vault image/video/gif). */
  backdrop?: string
  /** Backdrop darken scrim opacity (0–0.9, default 0.35 when unset). */
  dim?: number
  /** Optional backdrop blur in px (0–20). */
  blur?: number
  /** Optional stage camera framing & motion. */
  camera?: StageCamera
  /** Continuous visual effects (vignette, rain, embers, mood grading, etc.). */
  effects?: VisualEffectInstance[]
  /** 3-channel audio patch (music, ambience, stinger). */
  audio?: StageAudioPatch
  /** Interactive or decorative props placed on the stage (levers, signs, hidden objects). */
  props?: StageProp[]
}

export function cleanStageSet(raw: unknown): StageSet | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const backdrop = typeof v.backdrop === 'string' && v.backdrop.trim() ? v.backdrop.trim() : undefined
  const dim =
    typeof v.dim === 'number' && Number.isFinite(v.dim)
      ? Math.round(Math.max(0, Math.min(0.9, v.dim)) * 100) / 100
      : undefined
  const blur =
    typeof v.blur === 'number' && Number.isFinite(v.blur)
      ? Math.round(Math.max(0, Math.min(20, v.blur)))
      : undefined
  const camera = cleanStageCamera(v.camera)
  const effects = cleanVisualEffects(v.effects)
  const audio = cleanStageAudioPatch(v.audio)
  const props = cleanStageProps(v.props)
  const out: StageSet = {
    ...(backdrop ? { backdrop } : {}),
    ...(dim !== undefined ? { dim } : {}),
    ...(blur !== undefined && blur > 0 ? { blur } : {}),
    ...(camera ? { camera } : {}),
    ...(effects.length ? { effects } : {}),
    ...(audio ? { audio } : {}),
    ...(props?.length ? { props } : {})
  }
  return isStageSetEmpty(out) ? undefined : out
}

export function isStageSetEmpty(stage: StageSet | null | undefined): boolean {
  if (!stage) return true
  return (
    !stage.backdrop &&
    stage.dim === undefined &&
    !stage.blur &&
    !stage.camera &&
    !(stage.effects && stage.effects.length > 0) &&
    !stage.audio &&
    !(stage.props && stage.props.length > 0)
  )
}

/**
 * Layers an override `StageSet` (e.g. a Storyboard node's per-beat combat lighting/audio/extra props)
 * cleanly on top of a base `StageSet` (e.g. a `World Place`'s canonical Stage) without mutating either.
 * Effects and props merge by `id` (override replaces same-id items and appends new ones).
 */
export function mergeStageSets(base: StageSet | undefined, override: StageSet | undefined): StageSet | undefined {
  if (!base && !override) return undefined
  if (!base) return override
  if (!override) return base

  const effects = mergeById(base.effects, override.effects)
  const props = mergeById(base.props, override.props)
  const audio: StageAudioPatch | undefined =
    base.audio || override.audio
      ? {
          ...(base.audio ?? {}),
          ...(override.audio ?? {})
        }
      : undefined

  const merged: StageSet = {
    ...(override.backdrop ?? base.backdrop ? { backdrop: override.backdrop ?? base.backdrop } : {}),
    ...(override.dim ?? base.dim !== undefined ? { dim: override.dim ?? base.dim } : {}),
    ...(override.blur ?? base.blur ? { blur: override.blur ?? base.blur } : {}),
    ...(override.camera ?? base.camera ? { camera: override.camera ?? base.camera } : {}),
    ...(effects.length ? { effects } : {}),
    ...(audio ? { audio } : {}),
    ...(props.length ? { props } : {})
  }
  return isStageSetEmpty(merged) ? undefined : merged
}

function mergeById<T extends { id: string }>(base: T[] | undefined, over: T[] | undefined): T[] {
  const b = base ?? []
  const o = over ?? []
  if (!b.length) return o
  if (!o.length) return b
  const overMap = new Map(o.map((item) => [item.id, item]))
  const out: T[] = []
  for (const item of b) {
    out.push(overMap.get(item.id) ?? item)
    overMap.delete(item.id)
  }
  for (const item of overMap.values()) out.push(item)
  return out
}

/** Read a Place's canonical `StageSet` from its `Stage` field (JSON-encoded string). */
export function readPlaceStage(place: WorldEntity | null | undefined): StageSet | undefined {
  if (!place) return undefined
  const raw = place.Stage
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  try {
    return cleanStageSet(JSON.parse(raw))
  } catch {
    return undefined
  }
}

/** Serialize a `StageSet` for storage in a Place's `Stage` field (empty string clears it). */
export function serializePlaceStage(stage: StageSet | null | undefined): string {
  const cleaned = cleanStageSet(stage)
  return cleaned ? JSON.stringify(cleaned) : ''
}

export interface PlaceStageRef {
  worldId: string
  placeKey: string
}

/**
 * Parse a Place reference (`@world:<worldId>/place/<placeKey>`, `<worldId>/place/<placeKey>`,
 * `<worldId>/<placeKey>`, or bare `<placeKey>` when `fallbackWorldId` is supplied).
 */
export function parsePlaceStageRef(ref: string | null | undefined, fallbackWorldId?: string | null): PlaceStageRef | null {
  if (!ref || typeof ref !== 'string') return null
  const clean = ref.trim().replace(/^@world:/i, '').replace(/^"|"$/g, '')
  if (!clean) return null
  const parts = clean.split('/').filter(Boolean)
  if (parts.length >= 3 && parts[1] === 'place') {
    return { worldId: parts[0], placeKey: parts.slice(2).join('/') }
  }
  if (parts.length === 2) {
    return { worldId: parts[0], placeKey: parts[1] }
  }
  if (parts.length === 1 && fallbackWorldId?.trim()) {
    return { worldId: fallbackWorldId.trim(), placeKey: parts[0] }
  }
  return null
}

/** Format a canonical Place reference string (`@world:<worldId>/place/<placeKey>`). */
export function formatPlaceStageRef(worldId: string, placeKey: string): string {
  return `@world:${worldId}/place/${placeKey}`
}
