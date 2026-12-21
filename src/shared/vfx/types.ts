import type { SfxCue } from '../audio'
import type { ColorStop, CurveStop, SpriteCrop } from '../graphTypes/overTime'
import { toId } from '../ids'

export type VfxCategory = 'weather' | 'spell' | 'combat' | 'ambient' | 'screen' | 'prop'
export type VfxSpace = 'world' | 'screen' | 'projectile'
export type VfxSimulationSpace = 'world' | 'local'
export type VfxBlendMode = 'normal' | 'add' | 'screen' | 'multiply'
export type VfxPlayMode = 'one_shot' | 'looping'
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

export type VfxSpriteCrop = SpriteCrop

export interface VfxColorStop extends ColorStop {
  color: VfxColorValue
}

export type VfxCurveStop = CurveStop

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

export interface VfxEventEdge {
  fromNodeId: string
  fromPort: string
  toNodeId: string
  toPort: string
}

export interface VfxFlowNodeConfig {
  id: string
  kind: string
  params: Record<string, unknown>
}

export interface VfxEventGraph {
  /** Node ID of the root event entry node (defaults to 'root'). */
  rootId: string
  /** Custom events registered on the root node (in addition to start, stop, impact, travel). */
  events: string[]
  /** Compiled timing / flow control nodes (delay, repeat, sequence, chance, cooldown). */
  flowNodes: VfxFlowNodeConfig[]
  /** All event wires between root, flow nodes, layers, and sub-emitters. */
  edges: VfxEventEdge[]
}

export interface VfxLayerDef {
  id: string
  name: string
  /** Open string ID matching a registered LayerRunner: 'particle_emitter' | 'ribbon_trail' | 'light_glow' | 'shockwave_ring' | 'sprite_flash' | 'beam_bolt' | 'decal_mark' | 'audio_cue' | 'screen_fx' */
  kind: string
  enabled?: boolean
  /** Per-layer playback lifecycle: 'one_shot' drains & fires On End; 'looping' runs until Stop. */
  playMode?: VfxPlayMode
  /** Legacy 1-hop trigger event (used only when upgrading pre-event-graph prefabs). */
  triggerEvent?: VfxLayerTriggerEvent
  /** Legacy 1-hop layer chain (used only when upgrading pre-event-graph prefabs). */
  afterLayerId?: string
  /** Legacy detached marker (used only when upgrading pre-event-graph prefabs). */
  detached?: boolean
  startDelayMs?: number
  durationMs?: number
  simulationSpace?: VfxSimulationSpace
  blendMode?: VfxBlendMode
  /** Position offset from trigger origin [x, y] in px */
  offset?: [number, number]
  /** Optional composable motion driver overriding prefab-level motion for this layer */
  motion?: VfxMotionConfig
  /** Particle emitter properties */
  sprite?: VfxSpriteKey
  /** Optional custom vault asset ID (image/PNG/SVG or assetId#spriteId atlas slice) overriding built-in sprite */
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
  /** Base directional velocity [vx, vy] in px/s */
  velocity?: [number, number]
  /** Random ± velocity spread [rx, ry] in px/s */
  velocityRandom?: [number, number]
  /** Constant directional acceleration [gx, gy] in px/s² */
  gravity?: [number, number]
  /** Linear velocity drag (0 = none, 0.99 = heavy damping) */
  drag?: number
  /** Directional wind force [wx, wy] in px/s² (with gentle organic sway) */
  wind?: [number, number]
  /** Chaotic 2D swirl turbulence [tx, ty] in px/s² */
  turbulence?: [number, number]
  /** Continuous particle spin speed in deg/s (random CW/CCW per particle) */
  spinDeg?: number
  /** Orients each particle sprite along its velocity vector */
  alignToVelocity?: boolean
  /** Radial vortex force [pull, swirl] in px/s² around origin (positive pull = inward) */
  vortex?: [number, number]
  /** Vortex field radius in px */
  vortexRadius?: number
  /** Vortex core absorb/kill radius in px */
  vortexKillRadius?: number
  /** Floor bounce plane Y offset relative to origin in px (undefined/0 = disabled) */
  bounceY?: number
  /** Bounce restitution (0..1) */
  bounceRestitution?: number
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
  /** Custom/ECS event names this prefab listens for (e.g. ['onHit', 'onCrit']). */
  events?: string[]
  /** Compiled event-driven execution graph (root -> flow nodes -> layers / sub-emitters). */
  eventGraph?: VfxEventGraph
  layers: VfxLayerDef[]
  subEmitters?: VfxSubEmitterRef[]
  builtin?: boolean
  updatedAt: number
}

/** Whether a prefab has any looping layer or infinite repeat node (projectiles are never infinite looping). */
export function isVfxPrefabLooping(prefab: VfxPrefab): boolean {
  if (prefab.space === 'projectile') return false
  if (prefab.looping) return true
  if (prefab.layers.some((l) => l.enabled !== false && l.playMode === 'looping')) return true
  if (prefab.eventGraph?.flowNodes.some((f) => f.kind === 'vfx_repeat' && Number(f.params.count ?? 3) === 0)) return true
  return false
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

/** A usable number: values are kept as saved, only NaN and Infinity are dropped. */
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const num =(v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb)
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
      t: num(x.t, 0),
      color: cleanColorValue(x.color),
      alpha: num(x.alpha, 1)
    }))
    .sort((a, b) => a.t - b.t)
  return out.length ? out : undefined
}

function cleanCurveStops(raw: unknown): VfxCurveStop[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
    .map((x) => ({
      t: num(x.t, 0),
      value: num(x.value, 1)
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
          timeMs: Math.round(num(b.timeMs, 0)),
          count: Math.round(num(b.count, 12))
        }))
    : undefined

  const sfxRaw = r.sfx && typeof r.sfx === 'object' ? (r.sfx as Record<string, unknown>) : null
  const sfxTrackId = sfxRaw ? str(sfxRaw.trackId || sfxRaw.track) : ''
  const sfx: SfxCue | undefined =
    sfxRaw && sfxTrackId
      ? {
          trackId: sfxTrackId,
          ...(fin(sfxRaw.volume) ? { volume: sfxRaw.volume } : {}),
          ...(fin(sfxRaw.delayMs) ? { delayMs: Math.round(sfxRaw.delayMs) } : {})
        }
      : undefined

  const cropRaw = r.customTileCrop && typeof r.customTileCrop === 'object' ? (r.customTileCrop as Record<string, unknown>) : null
  const customTileCrop: VfxSpriteCrop | undefined =
    cropRaw && str(cropRaw.assetId)
      ? {
          assetId: str(cropRaw.assetId),
          col: Math.max(0, Math.round(num(cropRaw.col, 0))),
          row: Math.max(0, Math.round(num(cropRaw.row, 0))),
          tileW: Math.round(num(cropRaw.tileW, 32)),
          tileH: Math.round(num(cropRaw.tileH, 32)),
          ...(str(cropRaw.previewDataUrl) ? { previewDataUrl: str(cropRaw.previewDataUrl) } : {})
        }
      : undefined

  const vec2Of = (v: unknown): [number, number] | undefined =>
    Array.isArray(v) && v.length >= 2 && fin(v[0]) && fin(v[1]) ? [v[0], v[1]] : undefined

  const offset = vec2Of(r.offset)
  const velocity = vec2Of(r.velocity)
  const velocityRandom = vec2Of(r.velocityRandom)
  const gravity = vec2Of(r.gravity)
  const wind = vec2Of(r.wind)
  const turbulence = vec2Of(r.turbulence)
  const vortex = vec2Of(r.vortex)

  return {
    id,
    name,
    kind,
    ...(r.enabled === false ? { enabled: false } : {}),
    ...(r.playMode === 'looping' || r.playMode === 'one_shot' ? { playMode: r.playMode } : {}),
    ...(EVENT_NAME_RE.test(str(r.triggerEvent)) ? { triggerEvent: str(r.triggerEvent) as VfxLayerTriggerEvent } : {}),
    ...(str(r.afterLayerId) ? { afterLayerId: str(r.afterLayerId) } : {}),
    ...(r.detached === true ? { detached: true } : {}),
    ...(fin(r.startDelayMs) ? { startDelayMs: Math.round(r.startDelayMs) } : {}),
    ...(fin(r.durationMs) ? { durationMs: Math.round(r.durationMs) } : {}),
    ...(r.simulationSpace === 'local' || r.simulationSpace === 'world' ? { simulationSpace: r.simulationSpace } : {}),
    ...(VALID_BLENDS.has(str(r.blendMode)) ? { blendMode: str(r.blendMode) as VfxBlendMode } : {}),
    ...(offset ? { offset } : {}),
    ...(str(r.sprite) ? { sprite: str(r.sprite) as VfxSpriteKey } : {}),
    ...(str(r.customAssetId) ? { customAssetId: str(r.customAssetId) } : {}),
    ...(customTileCrop ? { customTileCrop } : {}),
    ...(fin(r.ratePerSec) ? { ratePerSec: r.ratePerSec } : {}),
    ...(bursts?.length ? { bursts } : {}),
    ...(fin(r.maxParticles) ? { maxParticles: Math.round(r.maxParticles) } : {}),
    ...(fin(r.lifeMinMs) ? { lifeMinMs: Math.round(r.lifeMinMs) } : {}),
    ...(fin(r.lifeMaxMs) ? { lifeMaxMs: Math.round(r.lifeMaxMs) } : {}),
    ...(fin(r.sizeMin) ? { sizeMin: r.sizeMin } : {}),
    ...(fin(r.sizeMax) ? { sizeMax: r.sizeMax } : {}),
    ...(velocity ? { velocity } : {}),
    ...(velocityRandom ? { velocityRandom } : {}),
    ...(gravity ? { gravity } : {}),
    ...(fin(r.drag) ? { drag: r.drag } : {}),
    ...(wind ? { wind } : {}),
    ...(turbulence ? { turbulence } : {}),
    ...(fin(r.spinDeg) ? { spinDeg: r.spinDeg } : {}),
    ...(r.alignToVelocity === true ? { alignToVelocity: true } : {}),
    ...(vortex ? { vortex } : {}),
    ...(fin(r.vortexRadius) ? { vortexRadius: r.vortexRadius } : {}),
    ...(fin(r.vortexKillRadius) ? { vortexKillRadius: r.vortexKillRadius } : {}),
    ...(fin(r.bounceY) ? { bounceY: r.bounceY } : {}),
    ...(fin(r.bounceRestitution) ? { bounceRestitution: r.bounceRestitution } : {}),
    ...(fin(r.speedMin) ? { speedMin: r.speedMin } : {}),
    ...(fin(r.speedMax) ? { speedMax: r.speedMax } : {}),
    ...(fin(r.angleMinDeg) ? { angleMinDeg: r.angleMinDeg } : {}),
    ...(fin(r.angleMaxDeg) ? { angleMaxDeg: r.angleMaxDeg } : {}),
    ...(str(r.color) ? { color: cleanColorValue(r.color) } : {}),
    ...(cleanColorStops(r.colorStops) ? { colorStops: cleanColorStops(r.colorStops) } : {}),
    ...(cleanCurveStops(r.sizeCurve) ? { sizeCurve: cleanCurveStops(r.sizeCurve) } : {}),
    ...(cleanCurveStops(r.alphaCurve) ? { alphaCurve: cleanCurveStops(r.alphaCurve) } : {}),
    ...(shape ? { shape } : {}),
    ...(behaviors?.length ? { behaviors } : {}),
    ...(fin(r.ribbonWidth) ? { ribbonWidth: r.ribbonWidth } : {}),
    ...(fin(r.ribbonLength) ? { ribbonLength: Math.round(r.ribbonLength) } : {}),
    ...(str(r.ribbonColor) ? { ribbonColor: cleanColorValue(r.ribbonColor) } : {}),
    ...(fin(r.lightRadius) ? { lightRadius: r.lightRadius } : {}),
    ...(fin(r.lightIntensity) ? { lightIntensity: r.lightIntensity } : {}),
    ...(fin(r.lightFlicker) ? { lightFlicker: r.lightFlicker } : {}),
    ...(str(r.lightColor) ? { lightColor: cleanColorValue(r.lightColor) } : {}),
    ...(sfx ? { sfx } : {}),
    ...(str(r.screenImpactId) ? { screenImpactId: str(r.screenImpactId) } : {}),
    ...(fin(r.screenIntensity) ? { screenIntensity: r.screenIntensity } : {}),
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
  const durationMs = Math.round(num(r.durationMs, looping ? 0 : 1200))
  const warmupMs = fin(r.warmupMs) ? Math.round(r.warmupMs) : undefined

  const mRaw = r.motion && typeof r.motion === 'object' ? (r.motion as Record<string, unknown>) : null
  const motion: VfxMotionConfig | undefined =
    mRaw && str(mRaw.kind)
      ? {
          kind: str(mRaw.kind),
          ...(fin(mRaw.speed) ? { speed: mRaw.speed } : {}),
          ...(fin(mRaw.arcHeight) ? { arcHeight: mRaw.arcHeight } : {}),
          ...(fin(mRaw.orbitRadius) ? { orbitRadius: mRaw.orbitRadius } : {}),
          ...(fin(mRaw.orbitSpeed) ? { orbitSpeed: mRaw.orbitSpeed } : {}),
          ...(fin(mRaw.jitter) ? { jitter: mRaw.jitter } : {})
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
          ...(fin(s.intervalMs) ? { intervalMs: Math.round(s.intervalMs) } : {}),
          ...(fin(s.chance) ? { chance: s.chance } : {}),
          ...(fin(s.scale) ? { scale: s.scale } : {})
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
