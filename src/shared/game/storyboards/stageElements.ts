import { cleanSfxCues, type SfxCue } from '../../audio'
import { cleanWorldMutations, type WorldMutation } from '../mutations'
import type { StoryPortSpec } from './types'

export type StageTextPreset = 'bottom' | 'top' | 'center' | 'left' | 'right' | 'free' | 'hidden'
export type StageTextStyle = 'plaque' | 'subtle' | 'dramatic' | 'bubble' | 'banner' | 'minimal'
export type StageTextAlign = 'left' | 'center' | 'right'
export type StageTextFont = 'serif' | 'display' | 'ui' | 'mono'
export type StageNameCase = 'default' | 'title' | 'upper' | 'lower'
export type StageTextTone = 'accent' | 'ink' | 'cyan' | 'alert' | 'ok' | 'amber'

export interface StageTextLayout {
  preset: StageTextPreset
  style?: StageTextStyle
  /** Normalized stage center X (0–100) when `preset === 'free'`. */
  x?: number
  /** Normalized stage center Y (0–100) when `preset === 'free'`. */
  y?: number
  /** Width as percentage of stage width (22–96). */
  widthPct?: number
  align?: StageTextAlign
  font?: StageTextFont
  nameCase?: StageNameCase
  nameTone?: StageTextTone
  textTone?: StageTextTone
}

export type StagePropKind = 'image' | 'text'
export type StagePropZBand = 'behind_cast' | 'over_cast' | 'over_ui'
export type StagePropTextStyle = 'signpost' | 'comic_shout' | 'plaque' | 'floating' | 'handwritten'
export type StagePropEnterAnim = 'none' | 'pop' | 'drop' | 'fade' | 'slide_left' | 'slide_right' | 'slide_up' | 'slam'
export type StagePropIdleAnim = 'none' | 'float' | 'pulse' | 'sway' | 'wobble'
export type StagePropCueAnim = 'none' | 'shake_light' | 'shake_heavy' | 'bounce' | 'spin' | 'flash' | 'splat'
export type StagePropHoverEffect = 'lift' | 'glow' | 'wobble' | 'none'
export type StagePropInteractionMode = 'branch' | 'trigger_fx' | 'agent_action'

export interface StagePropInteraction {
  mode: StagePropInteractionMode
  hoverCaption?: string
  hoverEffect?: StagePropHoverEffect
  /** Optional catalog check ID rolled on click (creates `:pass` and `:fail` output ports for `branch`). */
  checkId?: string
  dc?: number
  /** Optional flat % chance (1–99) rolled on click instead of a skill check. */
  chancePercent?: number
  /** Optional atomic mutations fired on click (or on passing roll). */
  mutations?: WorldMutation[]
  /** Optional one-shot stage impact effect ID triggered on click (e.g. `shake_heavy`, `flash_white`). */
  clickEffectId?: string
  /** Optional one-shot GPU VFX Prefab ID spawned at this prop's coordinates on click (e.g. `confetti_burst`, `fireball_explosion`). */
  clickVfxId?: string
  /** Optional one-shot prop animation fired on click (e.g. `shake_heavy`, `bounce`, `splat`). */
  clickAnim?: StagePropCueAnim
  /** Optional one-shot SFX played on click. */
  clickSfx?: SfxCue[]
  /** For `agent_action`: narrative action text recorded & sent to the agent / DM when clicked. */
  actionText?: string
  /** When true, clicking triggers effects/mutations without advancing off the stage (great for gags & inspectable clues). */
  stayOnStage?: boolean
}

export interface StageProp {
  id: string
  kind: StagePropKind
  label?: string
  /** Normalized stage center X (0–100). */
  x: number
  /** Normalized stage center Y (0–100). */
  y: number
  /** Width as percentage of stage width (4–95). */
  widthPct: number
  rotationDeg?: number
  opacity?: number
  zBand: StagePropZBand
  /** Asset ID when `kind === 'image'`. */
  image?: string
  /** Text/Markdown content (supports `{{var}}`) for text props or optional caption overlay. */
  text?: string
  textStyle?: StagePropTextStyle
  enterAnim?: StagePropEnterAnim
  enterMs?: number
  idleAnim?: StagePropIdleAnim
  /** One-shot animation fired when this prop enters or is cued on a line (e.g., signpost drops in, then shakes). */
  cueAnim?: StagePropCueAnim
  /** Optional stage impact effect fired alongside this prop's cue (e.g., `shake_light`). */
  cueEffectId?: string
  /** Optional looping GPU VFX Prefab anchored to this prop (e.g., `torch_flame`). */
  vfxPrefabId?: string
  /** Optional one-shot GPU VFX Prefab fired when this prop enters or cues. */
  cueVfxId?: string
  /** Optional SFX fired when this prop enters or cues. */
  cueSfx?: SfxCue[]
  requireFlag?: string
  hiddenIfFlag?: string
  interaction?: StagePropInteraction
}

const VALID_TEXT_PRESETS = new Set<string>(['bottom', 'top', 'center', 'left', 'right', 'free', 'hidden'])
const VALID_TEXT_STYLES = new Set<string>(['plaque', 'subtle', 'dramatic', 'bubble', 'banner', 'minimal'])
const VALID_TEXT_ALIGNS = new Set<string>(['left', 'center', 'right'])
const VALID_TEXT_FONTS = new Set<string>(['serif', 'display', 'ui', 'mono'])
const VALID_NAME_CASES = new Set<string>(['default', 'title', 'upper', 'lower'])
const VALID_TEXT_TONES = new Set<string>(['accent', 'ink', 'cyan', 'alert', 'ok', 'amber'])
const VALID_Z_BANDS = new Set<string>(['behind_cast', 'over_cast', 'over_ui'])
const VALID_PROP_TEXT_STYLES = new Set<string>(['signpost', 'comic_shout', 'plaque', 'floating', 'handwritten'])
const VALID_ENTER_ANIMS = new Set<string>(['none', 'pop', 'drop', 'fade', 'slide_left', 'slide_right', 'slide_up', 'slam'])
const VALID_IDLE_ANIMS = new Set<string>(['none', 'float', 'pulse', 'sway', 'wobble'])
const VALID_CUE_ANIMS = new Set<string>(['none', 'shake_light', 'shake_heavy', 'bounce', 'spin', 'flash', 'splat'])
const VALID_HOVER_EFFECTS = new Set<string>(['lift', 'glow', 'wobble', 'none'])
const VALID_INTERACTION_MODES = new Set<string>(['branch', 'trigger_fx', 'agent_action'])

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

export function cleanStageTextLayout(raw: unknown): StageTextLayout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const presetRaw = str(v.preset).trim()
  const preset: StageTextPreset = VALID_TEXT_PRESETS.has(presetRaw) ? (presetRaw as StageTextPreset) : 'bottom'
  const styleRaw = str(v.style).trim()
  const style = VALID_TEXT_STYLES.has(styleRaw) ? (styleRaw as StageTextStyle) : undefined
  const alignRaw = str(v.align).trim()
  const align = VALID_TEXT_ALIGNS.has(alignRaw) ? (alignRaw as StageTextAlign) : undefined
  const fontRaw = str(v.font).trim()
  const font = VALID_TEXT_FONTS.has(fontRaw) ? (fontRaw as StageTextFont) : undefined
  const nameCaseRaw = str(v.nameCase).trim()
  const nameCase = VALID_NAME_CASES.has(nameCaseRaw) && nameCaseRaw !== 'default' ? (nameCaseRaw as StageNameCase) : undefined
  const nameToneRaw = str(v.nameTone).trim()
  const nameTone = VALID_TEXT_TONES.has(nameToneRaw) ? (nameToneRaw as StageTextTone) : undefined
  const textToneRaw = str(v.textTone).trim()
  const textTone = VALID_TEXT_TONES.has(textToneRaw) ? (textToneRaw as StageTextTone) : undefined
  const x = typeof v.x === 'number' && Number.isFinite(v.x) ? Math.round(clamp(v.x, 4, 96) * 10) / 10 : undefined
  const y = typeof v.y === 'number' && Number.isFinite(v.y) ? Math.round(clamp(v.y, 6, 94) * 10) / 10 : undefined
  const widthPct =
    typeof v.widthPct === 'number' && Number.isFinite(v.widthPct) ? Math.round(clamp(v.widthPct, 22, 96)) : undefined
  if (
    preset === 'bottom' &&
    !style &&
    !align &&
    !font &&
    !nameCase &&
    !nameTone &&
    !textTone &&
    x === undefined &&
    y === undefined &&
    widthPct === undefined
  ) {
    return undefined
  }
  return {
    preset,
    ...(style ? { style } : {}),
    ...(x !== undefined ? { x } : {}),
    ...(y !== undefined ? { y } : {}),
    ...(widthPct !== undefined ? { widthPct } : {}),
    ...(align ? { align } : {}),
    ...(font ? { font } : {}),
    ...(nameCase ? { nameCase } : {}),
    ...(nameTone ? { nameTone } : {}),
    ...(textTone ? { textTone } : {})
  }
}

export function formatSpeakerDisplayName(name: string, nameCase?: StageNameCase): string {
  const clean = name.trim()
  if (!clean) return ''
  if (nameCase === 'upper') return clean.toUpperCase()
  if (nameCase === 'lower') return clean.toLowerCase()
  if (nameCase === 'title') {
    return clean.replace(/\b\w/g, (ch) => ch.toUpperCase())
  }
  return clean
}

export function cleanStagePropInteraction(raw: unknown): StagePropInteraction | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const modeRaw = str(v.mode).trim()
  if (!VALID_INTERACTION_MODES.has(modeRaw)) return undefined
  const mode = modeRaw as StagePropInteractionMode
  const hoverCaption = str(v.hoverCaption).trim()
  const hoverRaw = str(v.hoverEffect).trim()
  const hoverEffect = VALID_HOVER_EFFECTS.has(hoverRaw) ? (hoverRaw as StagePropHoverEffect) : undefined
  const checkId = str(v.checkId).trim()
  const dc = typeof v.dc === 'number' && Number.isFinite(v.dc) ? Math.max(1, Math.round(v.dc)) : undefined
  const chancePercent =
    typeof v.chancePercent === 'number' && Number.isFinite(v.chancePercent) && v.chancePercent > 0
      ? Math.round(clamp(v.chancePercent, 1, 99))
      : undefined
  const mutations = cleanWorldMutations(v.mutations)
  const clickEffectId = str(v.clickEffectId).trim()
  const clickAnimRaw = str(v.clickAnim).trim()
  const clickAnim = VALID_CUE_ANIMS.has(clickAnimRaw) && clickAnimRaw !== 'none' ? (clickAnimRaw as StagePropCueAnim) : undefined
  const clickSfx = cleanSfxCues(v.clickSfx)
  const actionText = str(v.actionText)
  return {
    mode,
    ...(hoverCaption ? { hoverCaption } : {}),
    ...(hoverEffect ? { hoverEffect } : {}),
    ...(checkId ? { checkId } : {}),
    ...(dc !== undefined ? { dc } : {}),
    ...(chancePercent !== undefined ? { chancePercent } : {}),
    ...(mutations.length ? { mutations } : {}),
    ...(clickEffectId ? { clickEffectId } : {}),
    ...(clickAnim ? { clickAnim } : {}),
    ...(str(v.clickVfxId).trim() ? { clickVfxId: str(v.clickVfxId).trim() } : {}),
    ...(clickSfx.length ? { clickSfx } : {}),
    ...(actionText.trim() ? { actionText } : {}),
    ...(typeof v.stayOnStage === 'boolean' ? { stayOnStage: v.stayOnStage } : {})
  }
}

export function cleanStageProp(raw: unknown, idx = 0): StageProp | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const id = str(v.id).trim() || `prop_${idx + 1}`
  const kind: StagePropKind = v.kind === 'text' ? 'text' : 'image'
  const label = str(v.label).trim()
  const zRaw = str(v.zBand).trim()
  const zBand: StagePropZBand = VALID_Z_BANDS.has(zRaw) ? (zRaw as StagePropZBand) : 'over_cast'
  const image = str(v.image).trim()
  const text = str(v.text)
  const textStyleRaw = str(v.textStyle).trim()
  const textStyle = VALID_PROP_TEXT_STYLES.has(textStyleRaw) ? (textStyleRaw as StagePropTextStyle) : undefined
  const enterRaw = str(v.enterAnim).trim()
  const enterAnim = VALID_ENTER_ANIMS.has(enterRaw) && enterRaw !== 'none' ? (enterRaw as StagePropEnterAnim) : undefined
  const enterMs =
    typeof v.enterMs === 'number' && Number.isFinite(v.enterMs) ? Math.round(clamp(v.enterMs, 80, 4000)) : undefined
  const idleRaw = str(v.idleAnim).trim()
  const idleAnim = VALID_IDLE_ANIMS.has(idleRaw) && idleRaw !== 'none' ? (idleRaw as StagePropIdleAnim) : undefined
  const cueRaw = str(v.cueAnim).trim()
  const cueAnim = VALID_CUE_ANIMS.has(cueRaw) && cueRaw !== 'none' ? (cueRaw as StagePropCueAnim) : undefined
  const cueEffectId = str(v.cueEffectId).trim()
  const vfxPrefabId = str(v.vfxPrefabId).trim()
  const cueVfxId = str(v.cueVfxId).trim()
  const cueSfx = cleanSfxCues(v.cueSfx)
  const requireFlag = str(v.requireFlag).trim()
  const hiddenIfFlag = str(v.hiddenIfFlag).trim()
  const interaction = cleanStagePropInteraction(v.interaction)
  const rotationDeg =
    typeof v.rotationDeg === 'number' && Number.isFinite(v.rotationDeg) && v.rotationDeg !== 0
      ? Math.round(clamp(v.rotationDeg, -180, 180))
      : undefined
  const opacity =
    typeof v.opacity === 'number' && Number.isFinite(v.opacity) && v.opacity < 1
      ? Math.round(clamp(v.opacity, 0.05, 1) * 100) / 100
      : undefined

  return {
    id,
    kind,
    ...(label ? { label } : {}),
    x: Math.round(clamp(num(v.x, 50), 2, 98) * 10) / 10,
    y: Math.round(clamp(num(v.y, 45), 2, 98) * 10) / 10,
    widthPct: Math.round(clamp(num(v.widthPct, kind === 'text' ? 28 : 20), 4, 95) * 10) / 10,
    ...(rotationDeg !== undefined ? { rotationDeg } : {}),
    ...(opacity !== undefined ? { opacity } : {}),
    zBand,
    ...(image ? { image } : {}),
    ...(text ? { text } : {}),
    ...(textStyle ? { textStyle } : {}),
    ...(enterAnim ? { enterAnim } : {}),
    ...(enterMs !== undefined ? { enterMs } : {}),
    ...(idleAnim ? { idleAnim } : {}),
    ...(cueAnim ? { cueAnim } : {}),
    ...(cueEffectId ? { cueEffectId } : {}),
    ...(vfxPrefabId ? { vfxPrefabId } : {}),
    ...(cueVfxId ? { cueVfxId } : {}),
    ...(cueSfx.length ? { cueSfx } : {}),
    ...(requireFlag ? { requireFlag } : {}),
    ...(hiddenIfFlag ? { hiddenIfFlag } : {}),
    ...(interaction ? { interaction } : {})
  }
}

export function cleanStageProps(raw: unknown): StageProp[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const seen = new Set<string>()
  const out: StageProp[] = []
  for (let i = 0; i < raw.length; i += 1) {
    const p = cleanStageProp(raw[i], i)
    if (!p || seen.has(p.id)) continue
    seen.add(p.id)
    out.push(p)
  }
  return out.length ? out : undefined
}

export function createDefaultStageProp(
  preset: 'image' | 'text' | 'choice_image',
  opts?: { x?: number; y?: number; image?: string; label?: string }
): StageProp {
  const id = `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
  if (preset === 'text') {
    return {
      id,
      kind: 'text',
      label: opts?.label || 'Signpost',
      x: opts?.x ?? 50,
      y: opts?.y ?? 32,
      widthPct: 28,
      zBand: 'over_cast',
      text: 'Beware of the Cake',
      textStyle: 'signpost',
      enterAnim: 'pop'
    }
  }
  if (preset === 'choice_image') {
    return {
      id,
      kind: 'image',
      label: opts?.label || 'Choice Object',
      x: opts?.x ?? 50,
      y: opts?.y ?? 48,
      widthPct: 20,
      zBand: 'over_ui',
      ...(opts?.image ? { image: opts.image } : {}),
      enterAnim: 'pop',
      interaction: {
        mode: 'branch',
        hoverCaption: opts?.label || 'Inspect',
        hoverEffect: 'lift'
      }
    }
  }
  return {
    id,
    kind: 'image',
    label: opts?.label || 'Stage Prop',
    x: opts?.x ?? 50,
    y: opts?.y ?? 48,
    widthPct: 20,
    zBand: 'over_cast',
    ...(opts?.image ? { image: opts.image } : {}),
    enterAnim: 'pop'
  }
}

/** Collects graph output ports for all interactive `branch` props on a node (top-level or per-line). */
export function interactivePropPorts(props: readonly StageProp[] | undefined, lineProps?: readonly (readonly StageProp[] | undefined)[]): StoryPortSpec[] {
  const seen = new Set<string>()
  const all: StageProp[] = []
  const push = (list?: readonly StageProp[]) => {
    if (!list) return
    for (const p of list) {
      if (p.interaction?.mode !== 'branch') continue
      if (seen.has(p.id)) continue
      seen.add(p.id)
      all.push(p)
    }
  }
  push(props)
  if (lineProps) {
    for (const lp of lineProps) push(lp)
  }
  const ports: StoryPortSpec[] = []
  for (let i = 0; i < all.length; i += 1) {
    const p = all[i]
    const inter = p.interaction!
    const short = (p.label || inter.hoverCaption || p.text || `Prop ${i + 1}`).trim().slice(0, 22)
    const hasRoll = Boolean((inter.checkId && (inter.dc ?? 0) > 0) || (inter.chancePercent && inter.chancePercent > 0))
    if (hasRoll) {
      ports.push({ id: `prop:${p.id}:pass`, label: `${short} · Pass`, tone: 'ok' })
      ports.push({ id: `prop:${p.id}:fail`, label: `${short} · Fail`, tone: 'alert' })
    } else {
      ports.push({ id: `prop:${p.id}`, label: short, tone: 'accent' })
    }
  }
  return ports
}
