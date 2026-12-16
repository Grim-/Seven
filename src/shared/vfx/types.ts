import type { SfxCue } from '../audio'
import { toId } from '../ids'

export type VfxCategory = 'weather' | 'spell' | 'combat' | 'ambient' | 'screen' | 'prop'
export type VfxSpace = 'world' | 'screen' | 'projectile'
export type VfxSimulationSpace = 'world' | 'local'
export type VfxBlendMode = 'normal' | 'add' | 'screen' | 'multiply'
export type VfxSpriteCategory = 'gradients' | 'shapes' | 'energy' | 'nature'

export const VFX_SPRITE_CATEGORIES: readonly { id: VfxSpriteCategory; label: string }[] = [
  { id: 'gradients', label: 'Gradients & Glows' },
  { id: 'shapes', label: 'Solid Shapes' },
  { id: 'energy', label: 'Energy & Spells' },
  { id: 'nature', label: 'Nature & Weather' }
] as const

export const VFX_SPRITE_CATALOG = [
  // Gradients & Glows
  { key: 'soft_orb', label: 'Soft Orb', category: 'gradients' },
  { key: 'hot_core', label: 'Hot Core', category: 'gradients' },
  { key: 'halo_ring', label: 'Halo Ring', category: 'gradients' },
  { key: 'grad_linear', label: 'Linear Fade', category: 'gradients' },
  { key: 'grad_vertical', label: 'Vertical Veil', category: 'gradients' },
  { key: 'grad_diamond', label: 'Diamond Glow', category: 'gradients' },
  { key: 'grad_conic', label: 'Conic Sweep', category: 'gradients' },
  { key: 'grad_pill', label: 'Beam Capsule', category: 'gradients' },
  { key: 'lens_flare', label: 'Lens Flare', category: 'gradients' },
  { key: 'bokeh_disc', label: 'Bokeh Disc', category: 'gradients' },
  // Solid Shapes
  { key: 'solid_circle', label: 'Circle', category: 'shapes' },
  { key: 'solid_square', label: 'Square', category: 'shapes' },
  { key: 'rounded_square', label: 'Rounded Sq', category: 'shapes' },
  { key: 'solid_triangle', label: 'Triangle', category: 'shapes' },
  { key: 'solid_diamond', label: 'Diamond', category: 'shapes' },
  { key: 'solid_pentagon', label: 'Pentagon', category: 'shapes' },
  { key: 'solid_hexagon', label: 'Hexagon', category: 'shapes' },
  { key: 'solid_octagon', label: 'Octagon', category: 'shapes' },
  { key: 'solid_pill', label: 'Capsule', category: 'shapes' },
  { key: 'solid_chevron', label: 'Chevron', category: 'shapes' },
  { key: 'solid_cross', label: 'Cross', category: 'shapes' },
  { key: 'solid_heart', label: 'Heart', category: 'shapes' },
  // Energy, Spells & Combat
  { key: 'hard_spark', label: 'Spark', category: 'energy' },
  { key: 'ring', label: 'Ring', category: 'energy' },
  { key: 'double_ring', label: 'Double Ring', category: 'energy' },
  { key: 'star', label: '4-Pt Star', category: 'energy' },
  { key: 'star_5', label: '5-Pt Star', category: 'energy' },
  { key: 'star_6', label: '6-Pt Star', category: 'energy' },
  { key: 'starburst', label: 'Starburst', category: 'energy' },
  { key: 'crescent', label: 'Crescent', category: 'energy' },
  { key: 'lightning_bolt', label: 'Lightning', category: 'energy' },
  { key: 'spiral_vortex', label: 'Spiral', category: 'energy' },
  // Nature, Weather & Organic
  { key: 'rain_streak', label: 'Rain Streak', category: 'nature' },
  { key: 'smoke_puff', label: 'Smoke Puff', category: 'nature' },
  { key: 'wispy_cloud', label: 'Wispy Mist', category: 'nature' },
  { key: 'flame_wisp', label: 'Flame Wisp', category: 'nature' },
  { key: 'droplet', label: 'Droplet', category: 'nature' },
  { key: 'bubble', label: 'Bubble', category: 'nature' },
  { key: 'petal', label: 'Petal', category: 'nature' },
  { key: 'leaf', label: 'Leaf', category: 'nature' },
  { key: 'snowflake', label: 'Snowflake', category: 'nature' },
  { key: 'shard', label: 'Shard', category: 'nature' }
] as const

export type BuiltinVfxSpriteKey = (typeof VFX_SPRITE_CATALOG)[number]['key']
export type VfxSpriteKey = BuiltinVfxSpriteKey | (string & {})

export type BuiltinVfxSubEmitterEvent = 'onSpawn' | 'onTravel' | 'onImpact' | 'onParticleDeath' | 'onEnd'
/** Open event name: built-in lifecycle event OR any custom/ECS gameplay event (e.g. 'onHit', 'onBlock', 'onCrit'). */
export type VfxSubEmitterEvent = BuiltinVfxSubEmitterEvent | (string & {})

/** Semantic theme token or any #rrggbb hex colour string resolved at runtime on GPU. */
export type VfxColorToken =
  | 'accent'
  | 'accent-soft'
  | 'alert'
  | 'ok'
  | 'ink'
  | 'dim'
  | 'cyan'
  | 'amber'
  | 'purple'
  | 'bg'

export type VfxColorValue = VfxColorToken | `#${string}`

export type BuiltinVfxLayerTriggerEvent = 'onSpawn' | 'onTravel' | 'onImpact' | 'onEnd'
/** Open event name: built-in lifecycle event OR any custom/ECS gameplay event (e.g. 'onHit', 'onBlock', 'onCrit'). */
export type VfxLayerTriggerEvent = BuiltinVfxLayerTriggerEvent | (string & {})

export interface VfxSpriteCrop {
  assetId: string
  col: number
  row: number
  tileW: number
  tileH: number
  previewDataUrl?: string
}

export interface VfxColorStop {
  /** Normalized lifetime 0..1 */
  t: number
  color: VfxColorValue
  alpha: number
}

export interface VfxCurveStop {
  /** Normalized lifetime 0..1 */
  t: number
  value: number
}

export interface VfxMotionConfig {
  /** Open string ID matching a registered MotionDriver (e.g. 'linear', 'arc', 'beam', 'orbit'). */
  kind: string
  /** Travel speed in px/s when target is provided (fallback if durationMs === 0). */
  speed?: number
  /** Arc lift in pixels for 'arc' motion. */
  arcHeight?: number
  /** Orbit radius in pixels for 'orbit' motion. */
  orbitRadius?: number
  /** Angular speed (rad/s) for 'orbit' motion. */
  orbitSpeed?: number
  /** Jitter amplitude in pixels for jagged/beam motion. */
  jitter?: number
  /** Arbitrary extra parameters for custom registered MotionDrivers. */
  [key: string]: unknown
}

export interface VfxSpawnShapeDef {
  /** Open string ID matching a registered SpawnShape (e.g. 'point', 'circle_ring', 'box', 'line', 'screen_edge', 'viewport_fill', 'spiral', 'cone', 'polygon_perimeter'). */
  kind: string
  radius?: number
  innerRadius?: number
  width?: number
  height?: number
  /** Edge for 'screen_edge': 'top' | 'bottom' | 'left' | 'right' */
  edge?: 'top' | 'bottom' | 'left' | 'right'
  turns?: number
  arms?: number
  spread?: number
  length?: number
  angle?: number
  direction?: number
  sides?: number
  rotation?: number
  /** Arbitrary extra parameters for custom registered SpawnShapes. */
  [key: string]: unknown
}
export interface VfxBehaviorDef {
  /** Open string ID matching a registered ParticleBehavior (e.g. 'velocity', 'gravity', 'drag', 'wind_sway', 'turbulence', 'size_curve', 'alpha_curve', 'color_curve', 'spin', 'align_velocity'). */
  kind: string
  /** Arbitrary typed parameters read by the registered behavior class. */
  params: Record<string, unknown>
}

export interface VfxBurstDef {
  timeMs: number
  count: number
}

export interface VfxLayerDef {
  id: string
  name: string
  /** Open string ID matching a registered LayerRunner: 'particle_emitter' | 'ribbon_trail' | 'light_glow' | 'audio_cue' | 'screen_fx' */
  kind: string
  enabled?: boolean
  /** Lifecycle port wired into this layer from the Prefab root (defaults to 'onSpawn'). */
  triggerEvent?: VfxLayerTriggerEvent
  /** Optional upstream layer ID whose completion triggers this layer (layer-to-layer wiring). */
  afterLayerId?: string
  /** When disconnected in the node graph, stays on canvas detached until rewired. */
  detached?: boolean
  startDelayMs?: number
  durationMs?: number
  simulationSpace?: VfxSimulationSpace
  blendMode?: VfxBlendMode
  /** Particle emitter properties */
  sprite?: VfxSpriteKey
  /** Optional custom vault asset ID (image/PNG/SVG) overriding built-in sprite */
  customAssetId?: string
  /** Optional tilesheet tile crop overriding built-in sprite */
  customTileCrop?: VfxSpriteCrop
  ratePerSec?: number
  bursts?: VfxBurstDef[]
  maxParticles?: number
  lifeMinMs?: number
  lifeMaxMs?: number
  sizeMin?: number
  sizeMax?: number
  speedMin?: number
  speedMax?: number
  angleMinDeg?: number
  angleMaxDeg?: number
  color?: VfxColorValue
  colorStops?: VfxColorStop[]
  sizeCurve?: VfxCurveStop[]
  alphaCurve?: VfxCurveStop[]
  shape?: VfxSpawnShapeDef
  behaviors?: VfxBehaviorDef[]
  /** Ribbon trail properties */
  ribbonWidth?: number
  ribbonLength?: number
  ribbonColor?: VfxColorValue
  /** Light glow properties */
  lightRadius?: number
  lightIntensity?: number
  lightFlicker?: number
  lightColor?: VfxColorValue
  /** Audio cue layer */
  sfx?: SfxCue
  /** Screen / camera impact layer (e.g. 'shake_light', 'shake_heavy', 'flash_white', 'flash_red', 'lightning', 'zoom_punch', 'chromatic_hit') */
  screenImpactId?: string
  screenIntensity?: number
  /** Arbitrary typed parameters for custom registered VFX Layer types. */
  params?: Record<string, unknown>
}

export interface VfxSubEmitterRef {
  id: string
  event: VfxSubEmitterEvent
  prefabId: string
  /** Optional layer ID when wired from a specific Layer output (e.g., Emitter.onParticleDeath or Layer.onEnd). */
  sourceLayerId?: string
  /** When disconnected in the node graph, stays on canvas until rewired. */
  detached?: boolean
  /** For 'onTravel': spawn every N ms while projectile moves */
  intervalMs?: number
  /** Probability 0..1 (useful for onParticleDeath raindrop splashes / splits) */
  chance?: number
  /** Scale multiplier passed to child instance */
  scale?: number
}

export interface VfxPrefab {
  id: string
  name: string
  category: VfxCategory
  space: VfxSpace
  looping: boolean
  /** 0 = infinite while looping; sane default 1200ms for one-shots */
  durationMs: number
  /** Pre-step simulation on spawn (e.g. 2000ms for steady rain or torches) */
  warmupMs?: number
  /** Marks a full-screen (`space: 'screen'`) looping prefab as a selectable Atmosphere button in the Atmosphere picker. */
  atmosphere?: boolean
  motion?: VfxMotionConfig
  /** Custom/ECS event names this prefab listens for (e.g. ['onHit', 'onCrit']). Shown as On Event nodes in VFX Studio. */
  events?: string[]
  layers: VfxLayerDef[]
  subEmitters?: VfxSubEmitterRef[]
  builtin?: boolean
  updatedAt: number
}

const VALID_CATEGORIES = new Set<string>(['weather', 'spell', 'combat', 'ambient', 'screen', 'prop'])
const VALID_SPACES = new Set<string>(['world', 'screen', 'projectile'])
const VALID_BLENDS = new Set<string>(['normal', 'add', 'screen', 'multiply'])
const VALID_COLORS = new Set<string>([
  'accent',
  'accent-soft',
  'alert',
  'ok',
  'ink',
  'dim',
  'cyan',
  'amber',
  'purple',
  'bg'
])
const EVENT_NAME_RE = /^[a-zA-Z0-9_.:-]{1,48}$/
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

function cleanColorValue(raw: unknown, fb: VfxColorValue = 'accent'): VfxColorValue {
  const s = str(raw)
  if (VALID_COLORS.has(s)) return s as VfxColorToken
  if (HEX_COLOR_RE.test(s)) return s.toLowerCase() as `#${string}`
  return fb
}
function cleanSpawnShape(raw: unknown): VfxSpawnShapeDef | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const s = raw as Record<string, unknown>
  const kind = str(s.kind)
  if (!kind) return undefined

  return {
    kind,
    ...(typeof s.radius === 'number' ? { radius: s.radius } : {}),
    ...(typeof s.innerRadius === 'number' ? { innerRadius: s.innerRadius } : {}),
    ...(typeof s.width === 'number' ? { width: s.width } : {}),
    ...(typeof s.height === 'number' ? { height: s.height } : {}),
    ...(s.edge === 'top' || s.edge === 'bottom' || s.edge === 'left' || s.edge === 'right' ? { edge: s.edge } : {}),
    ...(typeof s.turns === 'number' ? { turns: s.turns } : {}),
    ...(typeof s.arms === 'number' ? { arms: s.arms } : {}),
    ...(typeof s.spread === 'number' ? { spread: s.spread } : {}),
    ...(typeof s.length === 'number' ? { length: s.length } : {}),
    ...(typeof s.angle === 'number' ? { angle: s.angle } : {}),
    ...(typeof s.direction === 'number' ? { direction: s.direction } : {}),
    ...(typeof s.sides === 'number' ? { sides: s.sides } : {}),
    ...(typeof s.rotation === 'number' ? { rotation: s.rotation } : {}),
  }
}
function cleanColorStops(raw: unknown): VfxColorStop[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => ({
      t: clamp(num(x.t, 0), 0, 1),
      color: cleanColorValue(x.color),
      alpha: clamp(num(x.alpha, 1), 0, 1)
    }))
    .sort((a, b) => a.t - b.t)
  return out.length ? out : undefined
}

function cleanCurveStops(raw: unknown, lo: number, hi: number): VfxCurveStop[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => ({
      t: clamp(num(x.t, 0), 0, 1),
      value: clamp(num(x.value, 1), lo, hi)
    }))
    .sort((a, b) => a.t - b.t)
  return out.length ? out : undefined
}

function cleanLayer(raw: unknown, idx: number): VfxLayerDef | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const kind = str(r.kind) || 'particle_emitter'
  const id = str(r.id) || `layer_${idx + 1}`
  const name = str(r.name) || `Layer ${idx + 1}`
  //const shapeRaw = r.shape && typeof r.shape === 'object' ? (r.shape as Record<string, unknown>) : null
  const shape = cleanSpawnShape(r.shape)

  const behaviors: VfxBehaviorDef[] | undefined = Array.isArray(r.behaviors)
    ? r.behaviors
        .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object')
        .map((b) => ({
          kind: str(b.kind),
          params: b.params && typeof b.params === 'object' && !Array.isArray(b.params)
            ? (b.params as Record<string, unknown>)
            : {}
        }))
        .filter((b) => Boolean(b.kind))
    : undefined

  const bursts: VfxBurstDef[] | undefined = Array.isArray(r.bursts)
    ? r.bursts
        .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object')
        .map((b) => ({
          timeMs: Math.round(clamp(num(b.timeMs, 0), 0, 30000)),
          count: Math.round(clamp(num(b.count, 12), 1, 400))
        }))
    : undefined

  const sfxRaw = r.sfx && typeof r.sfx === 'object' ? (r.sfx as Record<string, unknown>) : null
  const sfxTrackId = sfxRaw ? str(sfxRaw.trackId || sfxRaw.track) : ''
  const sfx: SfxCue | undefined =
    sfxRaw && sfxTrackId
      ? {
          trackId: sfxTrackId,
          ...(typeof sfxRaw.volume === 'number' ? { volume: clamp(sfxRaw.volume, 0, 1) } : {}),
          ...(typeof sfxRaw.delayMs === 'number' ? { delayMs: Math.round(clamp(sfxRaw.delayMs, 0, 15000)) } : {})
        }
      : undefined

  const cropRaw = r.customTileCrop && typeof r.customTileCrop === 'object' ? (r.customTileCrop as Record<string, unknown>) : null
  const customTileCrop: VfxSpriteCrop | undefined =
    cropRaw && str(cropRaw.assetId)
      ? {
          assetId: str(cropRaw.assetId),
          col: Math.max(0, Math.round(num(cropRaw.col, 0))),
          row: Math.max(0, Math.round(num(cropRaw.row, 0))),
          tileW: Math.round(clamp(num(cropRaw.tileW, 32), 4, 512)),
          tileH: Math.round(clamp(num(cropRaw.tileH, 32), 4, 512)),
          ...(str(cropRaw.previewDataUrl) ? { previewDataUrl: str(cropRaw.previewDataUrl) } : {})
        }
      : undefined

  return {
    id,
    name,
    kind,
    ...(r.enabled === false ? { enabled: false } : {}),
    ...(EVENT_NAME_RE.test(str(r.triggerEvent)) ? { triggerEvent: str(r.triggerEvent) as VfxLayerTriggerEvent } : {}),
    ...(str(r.afterLayerId) ? { afterLayerId: str(r.afterLayerId) } : {}),
    ...(r.detached === true ? { detached: true } : {}),
    ...(typeof r.startDelayMs === 'number' ? { startDelayMs: Math.round(clamp(r.startDelayMs, 0, 30000)) } : {}),
    ...(typeof r.durationMs === 'number' ? { durationMs: Math.round(clamp(r.durationMs, 0, 60000)) } : {}),
    ...(r.simulationSpace === 'local' || r.simulationSpace === 'world' ? { simulationSpace: r.simulationSpace } : {}),
    ...(VALID_BLENDS.has(str(r.blendMode)) ? { blendMode: str(r.blendMode) as VfxBlendMode } : {}),
    ...(str(r.sprite) ? { sprite: str(r.sprite) as VfxSpriteKey } : {}),
    ...(str(r.customAssetId) ? { customAssetId: str(r.customAssetId) } : {}),
    ...(customTileCrop ? { customTileCrop } : {}),
    ...(typeof r.ratePerSec === 'number' ? { ratePerSec: clamp(r.ratePerSec, 0, 600) } : {}),
    ...(bursts?.length ? { bursts } : {}),
    ...(typeof r.maxParticles === 'number' ? { maxParticles: Math.round(clamp(r.maxParticles, 1, 1500)) } : {}),
    ...(typeof r.lifeMinMs === 'number' ? { lifeMinMs: Math.round(clamp(r.lifeMinMs, 40, 30000)) } : {}),
    ...(typeof r.lifeMaxMs === 'number' ? { lifeMaxMs: Math.round(clamp(r.lifeMaxMs, 40, 30000)) } : {}),
    ...(typeof r.sizeMin === 'number' ? { sizeMin: clamp(r.sizeMin, 1, 400) } : {}),
    ...(typeof r.sizeMax === 'number' ? { sizeMax: clamp(r.sizeMax, 1, 400) } : {}),
    ...(typeof r.speedMin === 'number' ? { speedMin: clamp(r.speedMin, 0, 3000) } : {}),
    ...(typeof r.speedMax === 'number' ? { speedMax: clamp(r.speedMax, 0, 3000) } : {}),
    ...(typeof r.angleMinDeg === 'number' ? { angleMinDeg: clamp(r.angleMinDeg, -360, 360) } : {}),
    ...(typeof r.angleMaxDeg === 'number' ? { angleMaxDeg: clamp(r.angleMaxDeg, -360, 360) } : {}),
    ...(str(r.color) ? { color: cleanColorValue(r.color) } : {}),
    ...(cleanColorStops(r.colorStops) ? { colorStops: cleanColorStops(r.colorStops) } : {}),
    ...(cleanCurveStops(r.sizeCurve, 0, 5) ? { sizeCurve: cleanCurveStops(r.sizeCurve, 0, 5) } : {}),
    ...(cleanCurveStops(r.alphaCurve, 0, 1) ? { alphaCurve: cleanCurveStops(r.alphaCurve, 0, 1) } : {}),
    ...(shape ? { shape } : {}),
    ...(behaviors?.length ? { behaviors } : {}),
    ...(typeof r.ribbonWidth === 'number' ? { ribbonWidth: clamp(r.ribbonWidth, 1, 120) } : {}),
    ...(typeof r.ribbonLength === 'number' ? { ribbonLength: Math.round(clamp(r.ribbonLength, 2, 48)) } : {}),
    ...(str(r.ribbonColor) ? { ribbonColor: cleanColorValue(r.ribbonColor) } : {}),
    ...(typeof r.lightRadius === 'number' ? { lightRadius: clamp(r.lightRadius, 8, 800) } : {}),
    ...(typeof r.lightIntensity === 'number' ? { lightIntensity: clamp(r.lightIntensity, 0, 1.5) } : {}),
    ...(typeof r.lightFlicker === 'number' ? { lightFlicker: clamp(r.lightFlicker, 0, 1) } : {}),
    ...(str(r.lightColor) ? { lightColor: cleanColorValue(r.lightColor) } : {}),
    ...(sfx ? { sfx } : {}),
    ...(str(r.screenImpactId) ? { screenImpactId: str(r.screenImpactId) } : {}),
    ...(typeof r.screenIntensity === 'number' ? { screenIntensity: clamp(r.screenIntensity, 0.05, 1) } : {}),
    ...(r.params && typeof r.params === 'object' && !Array.isArray(r.params)
      ? { params: r.params as Record<string, unknown> }
      : {})
  }
}

export function cleanVfxPrefab(raw: unknown, fallbackId?: string): VfxPrefab | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const name = str(r.name) || str(fallbackId)
  if (!name) return null
  const rawId = str(r.id) || str(fallbackId) || toId(name)
  const id = toId(rawId) || rawId.replace(/[^a-zA-Z0-9_-]/g, '_')
  if (!id) return null

  const category: VfxCategory = VALID_CATEGORIES.has(str(r.category))
    ? (str(r.category) as VfxCategory)
    : 'spell'
  const space: VfxSpace = VALID_SPACES.has(str(r.space)) ? (str(r.space) as VfxSpace) : 'world'
  const looping = r.looping === true
  const durationMs = Math.round(clamp(num(r.durationMs, looping ? 0 : 1200), 0, 60000))
  const warmupMs =
    typeof r.warmupMs === 'number' && Number.isFinite(r.warmupMs)
      ? Math.round(clamp(r.warmupMs, 0, 8000))
      : undefined

  const mRaw = r.motion && typeof r.motion === 'object' ? (r.motion as Record<string, unknown>) : null
  const motion: VfxMotionConfig | undefined =
    mRaw && str(mRaw.kind)
      ? {
          kind: str(mRaw.kind),
          ...(typeof mRaw.speed === 'number' ? { speed: clamp(mRaw.speed, 20, 4000) } : {}),
          ...(typeof mRaw.arcHeight === 'number' ? { arcHeight: clamp(mRaw.arcHeight, -400, 400) } : {}),
          ...(typeof mRaw.orbitRadius === 'number' ? { orbitRadius: clamp(mRaw.orbitRadius, 4, 600) } : {}),
          ...(typeof mRaw.orbitSpeed === 'number' ? { orbitSpeed: clamp(mRaw.orbitSpeed, -20, 20) } : {}),
          ...(typeof mRaw.jitter === 'number' ? { jitter: clamp(mRaw.jitter, 0, 80) } : {})
        }
      : undefined

  const layers: VfxLayerDef[] = Array.isArray(r.layers)
    ? r.layers.map((l, i) => cleanLayer(l, i)).filter((l): l is VfxLayerDef => l !== null)
    : []

  const events: string[] | undefined = Array.isArray(r.events)
    ? [...new Set(r.events.map((e) => str(e)).filter((e) => EVENT_NAME_RE.test(e)))]
    : undefined

  const subEmitters: VfxSubEmitterRef[] | undefined = Array.isArray(r.subEmitters)
    ? r.subEmitters
        .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
        .map((s, i) => ({
          id: str(s.id) || `sub_${i + 1}`,
          event: (EVENT_NAME_RE.test(str(s.event)) ? str(s.event) : 'onImpact') as VfxSubEmitterEvent,
          prefabId: str(s.prefabId),
          ...(str(s.sourceLayerId) ? { sourceLayerId: str(s.sourceLayerId) } : {}),
          ...(s.detached === true ? { detached: true } : {}),
          ...(typeof s.intervalMs === 'number' ? { intervalMs: Math.round(clamp(s.intervalMs, 30, 5000)) } : {}),
          ...(typeof s.chance === 'number' ? { chance: clamp(s.chance, 0.01, 1) } : {}),
          ...(typeof s.scale === 'number' ? { scale: clamp(s.scale, 0.1, 4) } : {})
        }))
        .filter((s) => Boolean(s.prefabId))
    : undefined

  return {
    id,
    name,
    category,
    space,
    looping,
    durationMs,
    ...(warmupMs !== undefined && warmupMs > 0 ? { warmupMs } : {}),
    ...(r.atmosphere === true && space === 'screen' ? { atmosphere: true } : {}),
    ...(motion ? { motion } : {}),
    ...(events?.length ? { events } : {}),
    layers,
    ...(subEmitters?.length ? { subEmitters } : {}),
    ...(r.builtin === true ? { builtin: true } : {}),
    updatedAt: num(r.updatedAt, 0)
  }
}
