import { cleanSfxCues, type SfxCue } from '../../audio'
import { cleanWorldMutations, type WorldMutation } from '../mutations'
import type { StoryPortSpec } from './types'

export type StageTextPreset = 'bottom' | 'top' | 'center' | 'left' | 'right' | 'free' | 'hidden'
export type StageTextStyle = 'plaque' | 'subtle' | 'dramatic' | 'bubble' | 'banner' | 'minimal'
export type StageTextAlign = 'left' | 'center' | 'right'
export type StageTextFont = 'serif' | 'display' | 'ui' | 'mono'
export type StageNameCase = 'default' | 'title' | 'upper' | 'lower'
export type StageTextTone = 'accent' | 'ink' | 'cyan' | 'alert' | 'ok' | 'amber'

export type StageTextBorderSides = 'all' | 'top' | 'bottom' | 'y' | 'x' | 'left' | 'none'
export type StageNamePlateMode = 'tab' | 'plain' | 'hidden'

/**
 * Fine-grained dialogue box styling layered over the `style` preset ("Box Feel").
 * Every field is optional; unset = the preset's look. Colors are theme tones (never raw hex).
 */
export interface StageTextBoxStyle {
  // Box
  fillTone?: StageTextTone | 'bg'
  /** 0–1 background opacity (0 = fully transparent box). */
  fillOpacity?: number
  /** Backdrop blur px behind the box (0–24). */
  blurPx?: number
  borderTone?: StageTextTone
  borderPx?: number
  borderSides?: StageTextBorderSides
  radiusPx?: number
  padXPx?: number
  padYPx?: number
  minHeightPx?: number
  /** Overrides the default max width cap (px, 240–1600). */
  maxWidthPx?: number
  shadow?: boolean
  // Body text
  textSizePx?: number
  /** Unitless line height (1–2.4). */
  lineHeight?: number
  letterSpacingPx?: number
  textWeight?: 'normal' | 'bold' | 'black'
  italic?: boolean
  // Name plate
  nameFont?: StageTextFont
  nameSizePx?: number
  nameWeight?: 'normal' | 'bold' | 'black'
  nameLetterSpacingPx?: number
  namePlate?: StageNamePlateMode
  namePlateTone?: StageTextTone | 'bg'
  namePlateOpacity?: number
  namePlateBorderTone?: StageTextTone
}

export interface StageTextLayout {
  preset: StageTextPreset
  style?: StageTextStyle
  /** Fine-grained box / body / name plate styling. */
  box?: StageTextBoxStyle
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

export type StagePropKind = 'image' | 'text' | 'svg' | 'hotspot'
export type StagePropZBand = 'behind_cast' | 'over_cast' | 'over_ui'
/** `plain` = standalone scene text (title / location callout) with no box at all. */
export type StagePropTextStyle = 'signpost' | 'comic_shout' | 'plaque' | 'floating' | 'handwritten' | 'plain'
export type StagePropFontWeight = 'normal' | 'bold' | 'black'
/** Theme tone used for prop fills/borders; `bg` = the stage background token. */
export type StagePropFillTone = StageTextTone | 'bg'

/**
 * Editable typography & box styling for text / SVG props, layered on top of the chosen `textStyle` preset.
 * Colors are theme tones (never raw hex) so skins restyle props consistently.
 */
export interface StagePropTextFormat {
  font?: StageTextFont
  /** Font size in px (8–120). */
  sizePx?: number
  weight?: StagePropFontWeight
  italic?: boolean
  caps?: boolean
  align?: StageTextAlign
  /** Text color (or SVG `currentColor`). */
  tone?: StageTextTone
  fillTone?: StagePropFillTone
  /** Background opacity 0–1 (0 = transparent). */
  fillOpacity?: number
  borderTone?: StageTextTone
  /** Border width px (0–8). */
  borderPx?: number
  /** Padding px (0–48). */
  padPx?: number
  /** Corner radius px (0–40). */
  radiusPx?: number
  /** Drop shadow on (default follows preset). */
  shadow?: boolean
}
export type StagePropEnterAnim = 'none' | 'pop' | 'drop' | 'fade' | 'slide_left' | 'slide_right' | 'slide_up' | 'slam'
export type StagePropIdleAnim = 'none' | 'float' | 'pulse' | 'sway' | 'wobble'
export type StagePropCueAnim = 'none' | 'shake_light' | 'shake_heavy' | 'bounce' | 'spin' | 'flash' | 'splat'
export type StagePropHoverEffect = 'lift' | 'glow' | 'wobble' | 'none'
export type StagePropInteractionMode = 'branch' | 'trigger_fx' | 'agent_action' | 'run_storyboard'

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
  /** For `run_storyboard`: Storyboard ID launched when clicked (returns directly to the calling Chat/Stage). */
  storyboardId?: string
  /** When true, clicking triggers effects/mutations without advancing off the stage (great for gags & inspectable clues). */
  stayOnStage?: boolean
  /** For `branch`: what clicking sends — plain text, an `@kind:id` link, or `{{var}}`. Defaults to the prop label. */
  outValue?: string
  /** For `branch`: variable that receives `outValue` when clicked. */
  outVar?: string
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
  /** Height as percentage of stage height (4–95), used by `hotspot` clickable zones. */
  heightPct?: number
  /** Freeform polygon vertices in normalized stage coordinates (0–100) for `hotspot` click polygons. */
  points?: { x: number; y: number }[]
  rotationDeg?: number
  opacity?: number
  flipX?: boolean
  flipY?: boolean
  zBand: StagePropZBand
  /** Asset ID when `kind === 'image'`. */
  image?: string
  /** Inline SVG markup when `kind === 'svg'` (sanitized at render; `currentColor` follows `format.tone`). */
  svg?: string
  /** Text/Markdown content (supports `{{var}}`) for text props or optional caption overlay. */
  text?: string
  textStyle?: StagePropTextStyle
  /** Editable typography & box styling layered over `textStyle`. */
  format?: StagePropTextFormat
  enterAnim?: StagePropEnterAnim
  enterMs?: number
  idleAnim?: StagePropIdleAnim
  /** One-shot animation fired when this prop enters or is cued on a line (e.g., signpost drops in, then shakes). */
  cueAnim?: StagePropCueAnim
  /** Optional stage impact effect fired alongside this prop's cue (e.g., `shake_light`). */
  cueEffectId?: string
  /** Optional looping GPU VFX Prefab anchored to this prop (e.g., `torch_flame`). */
  vfxPrefabId?: string
  /** Scale multiplier for this prop's looping / cue / click VFX (0.2–4, default 1). */
  vfxScale?: number
  /** Intensity multiplier for this prop's looping / cue / click VFX (0.1–2, default 1). */
  vfxIntensity?: number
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
const VALID_PROP_TEXT_STYLES = new Set<string>(['signpost', 'comic_shout', 'plaque', 'floating', 'handwritten', 'plain'])
const VALID_FONT_WEIGHTS = new Set<string>(['normal', 'bold', 'black'])
const MAX_SVG_CHARS = 40000
const VALID_ENTER_ANIMS = new Set<string>(['none', 'pop', 'drop', 'fade', 'slide_left', 'slide_right', 'slide_up', 'slam'])
const VALID_IDLE_ANIMS = new Set<string>(['none', 'float', 'pulse', 'sway', 'wobble'])
const VALID_CUE_ANIMS = new Set<string>(['none', 'shake_light', 'shake_heavy', 'bounce', 'spin', 'flash', 'splat'])
const VALID_HOVER_EFFECTS = new Set<string>(['lift', 'glow', 'wobble', 'none'])
const VALID_INTERACTION_MODES = new Set<string>(['branch', 'trigger_fx', 'agent_action', 'run_storyboard'])

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

const VALID_BORDER_SIDES = new Set<string>(['all', 'top', 'bottom', 'y', 'x', 'left', 'none'])
const VALID_NAME_PLATES = new Set<string>(['tab', 'plain', 'hidden'])
const VALID_WEIGHTS = new Set<string>(['normal', 'bold', 'black'])

export function cleanStageTextBoxStyle(raw: unknown): StageTextBoxStyle | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const pick = <T extends string>(val: unknown, valid: Set<string>): T | undefined => {
    const s = str(val).trim()
    return valid.has(s) ? (s as T) : undefined
  }
  const tone = (val: unknown): StageTextTone | undefined => pick<StageTextTone>(val, VALID_TEXT_TONES)
  const fill = (val: unknown): StageTextTone | 'bg' | undefined => (str(val).trim() === 'bg' ? 'bg' : tone(val))
  const n = (val: unknown, lo: number, hi: number, step = 1): number | undefined =>
    typeof val === 'number' && Number.isFinite(val) ? Math.round(clamp(val, lo, hi) / step) * step : undefined
  const b = (val: unknown): boolean | undefined => (typeof val === 'boolean' ? val : undefined)
  const out: StageTextBoxStyle = {
    fillTone: fill(v.fillTone),
    fillOpacity: n(v.fillOpacity, 0, 1, 0.01),
    blurPx: n(v.blurPx, 0, 24),
    borderTone: tone(v.borderTone),
    borderPx: n(v.borderPx, 0, 8),
    borderSides: pick<StageTextBorderSides>(v.borderSides, VALID_BORDER_SIDES),
    radiusPx: n(v.radiusPx, 0, 40),
    padXPx: n(v.padXPx, 0, 80),
    padYPx: n(v.padYPx, 0, 64),
    minHeightPx: n(v.minHeightPx, 0, 320),
    maxWidthPx: n(v.maxWidthPx, 240, 1600, 10),
    shadow: b(v.shadow),
    textSizePx: n(v.textSizePx, 10, 48),
    lineHeight: n(v.lineHeight, 1, 2.4, 0.05),
    letterSpacingPx: n(v.letterSpacingPx, -2, 8, 0.5),
    textWeight: pick<'normal' | 'bold' | 'black'>(v.textWeight, VALID_WEIGHTS),
    italic: b(v.italic),
    nameFont: pick<StageTextFont>(v.nameFont, VALID_TEXT_FONTS),
    nameSizePx: n(v.nameSizePx, 10, 48),
    nameWeight: pick<'normal' | 'bold' | 'black'>(v.nameWeight, VALID_WEIGHTS),
    nameLetterSpacingPx: n(v.nameLetterSpacingPx, -2, 8, 0.5),
    namePlate: pick<StageNamePlateMode>(v.namePlate, VALID_NAME_PLATES),
    namePlateTone: fill(v.namePlateTone),
    namePlateOpacity: n(v.namePlateOpacity, 0, 1, 0.01),
    namePlateBorderTone: tone(v.namePlateBorderTone)
  }
  const entries = Object.entries(out).filter(([, val]) => val !== undefined)
  return entries.length ? (Object.fromEntries(entries) as StageTextBoxStyle) : undefined
}

export function cleanStageTextLayout(raw: unknown): StageTextLayout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const box = cleanStageTextBoxStyle(v.box)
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
    !box &&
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
    ...(box ? { box } : {}),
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
    ...(str(v.storyboardId).trim() ? { storyboardId: str(v.storyboardId).trim() } : {}),
    ...(typeof v.stayOnStage === 'boolean' ? { stayOnStage: v.stayOnStage } : {}),
    ...(str(v.outValue).trim() ? { outValue: str(v.outValue).trim() } : {}),
    ...(str(v.outVar).trim() ? { outVar: str(v.outVar).trim() } : {})
  }
}

export function cleanStagePropTextFormat(raw: unknown): StagePropTextFormat | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const pick = <T extends string>(val: unknown, valid: Set<string>): T | undefined => {
    const s = str(val).trim()
    return valid.has(s) ? (s as T) : undefined
  }
  const bounded = (val: unknown, lo: number, hi: number, step = 1): number | undefined =>
    typeof val === 'number' && Number.isFinite(val) ? Math.round(clamp(val, lo, hi) / step) * step : undefined
  const fillRaw = str(v.fillTone).trim()
  const out: StagePropTextFormat = {
    font: pick<StageTextFont>(v.font, VALID_TEXT_FONTS),
    sizePx: bounded(v.sizePx, 8, 120),
    weight: pick<StagePropFontWeight>(v.weight, VALID_FONT_WEIGHTS),
    italic: typeof v.italic === 'boolean' ? v.italic : undefined,
    caps: typeof v.caps === 'boolean' ? v.caps : undefined,
    align: pick<StageTextAlign>(v.align, VALID_TEXT_ALIGNS),
    tone: pick<StageTextTone>(v.tone, VALID_TEXT_TONES),
    fillTone: fillRaw === 'bg' ? 'bg' : pick<StageTextTone>(fillRaw, VALID_TEXT_TONES),
    fillOpacity: bounded(v.fillOpacity, 0, 1, 0.01),
    borderTone: pick<StageTextTone>(v.borderTone, VALID_TEXT_TONES),
    borderPx: bounded(v.borderPx, 0, 8),
    padPx: bounded(v.padPx, 0, 48),
    radiusPx: bounded(v.radiusPx, 0, 40),
    shadow: typeof v.shadow === 'boolean' ? v.shadow : undefined
  }
  const entries = Object.entries(out).filter(([, val]) => val !== undefined)
  return entries.length ? (Object.fromEntries(entries) as StagePropTextFormat) : undefined
}

export function cleanStageProp(raw: unknown, idx = 0): StageProp | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const id = str(v.id).trim() || `prop_${idx + 1}`
  const kind: StagePropKind =
    v.kind === 'text' ? 'text' : v.kind === 'svg' ? 'svg' : v.kind === 'hotspot' ? 'hotspot' : 'image'
  const label = str(v.label).trim()
  const svg = kind === 'svg' ? str(v.svg).trim().slice(0, MAX_SVG_CHARS) : ''
  const format = cleanStagePropTextFormat(v.format)
  const vfxScale =
    typeof v.vfxScale === 'number' && Number.isFinite(v.vfxScale) && v.vfxScale !== 1
      ? Math.round(clamp(v.vfxScale, 0.2, 4) * 100) / 100
      : undefined
  const vfxIntensity =
    typeof v.vfxIntensity === 'number' && Number.isFinite(v.vfxIntensity) && v.vfxIntensity !== 1
      ? Math.round(clamp(v.vfxIntensity, 0.1, 2) * 100) / 100
      : undefined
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

  const rawPoints = Array.isArray(v.points)
    ? v.points
        .map((pt) => {
          if (!pt || typeof pt !== 'object') return null
          const p = pt as { x?: unknown; y?: unknown }
          if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) return null
          return {
            x: Math.round(clamp(p.x, 0, 100) * 10) / 10,
            y: Math.round(clamp(p.y, 0, 100) * 10) / 10
          }
        })
        .filter((pt): pt is { x: number; y: number } => pt !== null)
    : undefined
  const points = rawPoints && rawPoints.length >= 3 ? rawPoints : undefined

  return {
    id,
    kind,
    ...(label ? { label } : {}),
    x: Math.round(clamp(num(v.x, 50), 2, 98) * 10) / 10,
    y: Math.round(clamp(num(v.y, 45), 2, 98) * 10) / 10,
    widthPct: Math.round(clamp(num(v.widthPct, kind === 'text' ? 28 : 20), 4, 95) * 10) / 10,
    ...(typeof v.heightPct === 'number' && Number.isFinite(v.heightPct)
      ? { heightPct: Math.round(clamp(v.heightPct, 4, 95) * 10) / 10 }
      : kind === 'hotspot'
        ? { heightPct: 24 }
        : {}),
    ...(points ? { points } : {}),
    ...(rotationDeg !== undefined ? { rotationDeg } : {}),
    ...(opacity !== undefined ? { opacity } : {}),
    ...(v.flipX === true ? { flipX: true } : {}),
    ...(v.flipY === true ? { flipY: true } : {}),
    zBand,
    ...(image ? { image } : {}),
    ...(svg ? { svg } : {}),
    ...(text ? { text } : {}),
    ...(textStyle ? { textStyle } : {}),
    ...(format ? { format } : {}),
    ...(vfxScale !== undefined ? { vfxScale } : {}),
    ...(vfxIntensity !== undefined ? { vfxIntensity } : {}),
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

/** Starter vector shape for new SVG props — draws in `currentColor` so the prop's text tone recolors it. */
export const DEFAULT_STAGE_PROP_SVG =
  '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z" fill="currentColor"/></svg>'

export function createDefaultStageProp(
  preset: 'image' | 'text' | 'choice_image' | 'title' | 'svg' | 'hotspot',
  opts?: { x?: number; y?: number; image?: string; label?: string }
): StageProp {
  const id = `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
  if (preset === 'hotspot') {
    const cx = opts?.x ?? 50
    const cy = opts?.y ?? 50
    const hw = 9
    const hh = 12
    return {
      id,
      kind: 'hotspot',
      label: opts?.label || 'Click Polygon',
      x: cx,
      y: cy,
      widthPct: hw * 2,
      heightPct: hh * 2,
      points: [
        { x: Math.max(2, cx - hw), y: Math.max(2, cy - hh) },
        { x: Math.min(98, cx + hw), y: Math.max(2, cy - hh) },
        { x: Math.min(98, cx + hw), y: Math.min(98, cy + hh) },
        { x: Math.max(2, cx - hw), y: Math.min(98, cy + hh) }
      ],
      zBand: 'over_ui',
      interaction: {
        mode: 'agent_action',
        hoverCaption: opts?.label || 'Inspect',
        hoverEffect: 'glow',
        actionText: `Inspected ${opts?.label || 'the area'}`,
        stayOnStage: true
      }
    }
  }
  if (preset === 'title') {
    return {
      id,
      kind: 'text',
      label: opts?.label || 'Scene Title',
      x: opts?.x ?? 50,
      y: opts?.y ?? 20,
      widthPct: 60,
      zBand: 'over_ui',
      text: 'Location Name',
      textStyle: 'plain',
      format: { font: 'display', sizePx: 34, weight: 'black', caps: true, align: 'center', tone: 'ink', shadow: true },
      enterAnim: 'fade',
      enterMs: 900
    }
  }
  if (preset === 'svg') {
    return {
      id,
      kind: 'svg',
      label: opts?.label || 'Vector Shape',
      x: opts?.x ?? 50,
      y: opts?.y ?? 45,
      widthPct: 12,
      zBand: 'over_cast',
      svg: DEFAULT_STAGE_PROP_SVG,
      format: { tone: 'accent' },
      enterAnim: 'pop'
    }
  }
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
