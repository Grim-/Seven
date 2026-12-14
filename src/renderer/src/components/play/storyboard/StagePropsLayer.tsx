import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { ImagePlus, Sparkles } from 'lucide-react'
import {
  interpolateStoryVars,
  type StageProp,
  type StagePropCueAnim,
  type StagePropEnterAnim,
  type StagePropFillTone,
  type StagePropFontWeight,
  type StagePropIdleAnim,
  type StagePropTextFormat,
  type StagePropTextStyle,
  type StagePropZBand,
  type StageTextBorderSides,
  type StageTextBoxStyle,
  type StageTextLayout,
  type StageTextTone
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { fitSvg, sanitizeSvg } from '../../../lib/safeSvg'
import { failed } from '../../../lib/notify'
import { playSfx } from '../../../store/audio'
import { PixiVfxHost, type VfxHostHandle, type VfxLoopingSpec } from '../../../vfx'
import { triggerStageEffect } from '../../backdrop/VisualEffectsLayer'
import { Markdown } from '../../chat/Markdown'
import { AssetMedia } from '../../pictures/AssetMedia'
import { useDialogue } from '../dialogue/dialogueStore'
import { STAGE_DIRECTION_SPEAKER } from '../hud/AgentNarrationStream'
import { sendParleyToChat } from '../parleyBridge'
import { applyStandaloneFlagMutations, type StageProps } from './types'

// ── Shared Text Box Placement Geometry (used identically by SceneLineStage & InteractiveVnStage) ──

export function resolveTextContainerPosition(layout?: StageTextLayout | null): {
  hidden: boolean
  className: string
  style: CSSProperties
} {
  if (!layout || layout.preset === 'bottom') {
    return {
      hidden: false,
      className: 'absolute bottom-7 left-1/2 -translate-x-1/2 z-10',
      style: { width: `${layout?.widthPct ?? 78}%`, maxWidth: '48rem' }
    }
  }
  if (layout.preset === 'hidden') {
    return { hidden: true, className: 'hidden', style: {} }
  }
  const width = `${layout.widthPct ?? (layout.preset === 'left' || layout.preset === 'right' ? 42 : 76)}%`
  if (layout.preset === 'top') {
    return {
      hidden: false,
      className: 'absolute top-7 left-1/2 -translate-x-1/2 z-10',
      style: { width, maxWidth: '48rem' }
    }
  }
  if (layout.preset === 'center') {
    return {
      hidden: false,
      className: 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10',
      style: { width, maxWidth: '46rem' }
    }
  }
  if (layout.preset === 'left') {
    return {
      hidden: false,
      className: 'absolute bottom-8 left-6 z-10',
      style: { width, maxWidth: '34rem' }
    }
  }
  if (layout.preset === 'right') {
    return {
      hidden: false,
      className: 'absolute bottom-8 right-6 z-10',
      style: { width, maxWidth: '34rem' }
    }
  }
  // 'free' custom normalized coordinates
  return {
    hidden: false,
    className: 'absolute -translate-x-1/2 -translate-y-1/2 z-10',
    style: {
      left: `${layout.x ?? 50}%`,
      top: `${layout.y ?? 78}%`,
      width: `${layout.widthPct ?? 68}%`,
      maxWidth: '52rem'
    }
  }
}

export function resolveTextPlaqueClass(style?: StageTextLayout['style'], hasSpeaker?: boolean): string {
  if (style === 'subtle') {
    return 'bg-bg/55 backdrop-blur-md border-t border-t-line/35 px-6 py-3.5 shadow-lg'
  }
  if (style === 'dramatic') {
    return 'shell-slate border-y-2 border-y-accent bg-bg/95 px-8 py-6 shadow-2xl ring-1 ring-accent/35'
  }
  if (style === 'bubble') {
    return 'shell-slate rounded-2xl border-2 border-accent/65 px-6 py-4 shadow-2xl'
  }
  if (style === 'banner') {
    return 'shell-slate border-x-0 border-y-2 border-y-accent/70 px-7 py-4 shadow-2xl'
  }
  if (style === 'minimal') {
    return 'bg-bg/75 backdrop-blur-sm border-l-2 border-l-accent px-5 py-3.5 shadow-xl'
  }
  return cn('shell-slate px-7 py-5 shadow-2xl', !hasSpeaker && 'border-t-2 border-t-accent/70')
}

export function resolveTextFontClass(font?: StageTextLayout['font']): string {
  if (font === 'display') return 'font-display'
  if (font === 'ui') return 'font-ui'
  if (font === 'mono') return 'font-data'
  return 'font-serif'
}

export function resolveTextToneClass(tone?: StageTextLayout['textTone'], fallback = 'text-ink/95'): string {
  if (tone === 'accent') return 'text-accent'
  if (tone === 'ink') return 'text-ink'
  if (tone === 'cyan') return 'text-tint-cyan'
  if (tone === 'alert') return 'text-alert'
  if (tone === 'ok') return 'text-ok'
  if (tone === 'amber') return 'text-tint-amber'
  return fallback
}

// ── Fine-grained Dialogue Box Styling (StageTextLayout.box) — shared by SceneLineStage & InteractiveVnStage ──

const BOX_TONE_VARS: Record<StageTextTone | 'bg', string> = {
  accent: '--color-accent',
  ink: '--color-ink',
  cyan: '--color-tint-cyan',
  alert: '--color-alert',
  ok: '--color-ok',
  amber: '--color-tint-amber',
  bg: '--color-bg'
}
const BOX_WEIGHTS = { normal: 400, bold: 700, black: 900 } as const

function toneMix(tone: StageTextTone | 'bg', opacity: number): string {
  return opacity <= 0 ? 'transparent' : `color-mix(in srgb, var(${BOX_TONE_VARS[tone]}) ${Math.round(opacity * 100)}%, transparent)`
}

function sideWidths(sides: StageTextBorderSides, px: number): string {
  const w = `${px}px`
  const map: Record<StageTextBorderSides, string> = {
    all: w,
    top: `${w} 0 0 0`,
    bottom: `0 0 ${w} 0`,
    y: `${w} 0`,
    x: `0 ${w}`,
    left: `0 0 0 ${w}`,
    none: '0'
  }
  return map[sides]
}

export interface ResolvedTextBoxStyle {
  /** Outer positioned container (max width override). */
  container: CSSProperties
  /** Main prose box. */
  plaque: CSSProperties
  /** Body text element. */
  body: CSSProperties
  /** Body font size/line-height set explicitly — callers should drop their preset size classes. */
  bodySized: boolean
  /** Name plate wrapper. */
  namePlate: CSSProperties
  /** Name text. */
  name: CSSProperties
  nameFontCls?: string
  namePlateMode: 'tab' | 'plain' | 'hidden'
}

export function resolveTextBoxStyle(box?: StageTextBoxStyle | null): ResolvedTextBoxStyle {
  const b = box ?? {}
  const container: CSSProperties = b.maxWidthPx ? { maxWidth: `${b.maxWidthPx}px` } : {}
  const plaque: CSSProperties = {}
  if (b.fillTone || b.fillOpacity !== undefined) plaque.background = toneMix(b.fillTone ?? 'bg', b.fillOpacity ?? 0.85)
  if (b.blurPx !== undefined) plaque.backdropFilter = b.blurPx > 0 ? `blur(${b.blurPx}px)` : 'none'
  if (b.borderPx !== undefined || b.borderTone || b.borderSides) {
    const sides = b.borderSides ?? 'all'
    const px = b.borderPx ?? 2
    plaque.borderStyle = sides === 'none' || px <= 0 ? 'none' : 'solid'
    plaque.borderWidth = sideWidths(sides, px)
    plaque.borderColor = `var(${BOX_TONE_VARS[b.borderTone ?? 'accent']})`
  }
  if (b.radiusPx !== undefined) plaque.borderRadius = `${b.radiusPx}px`
  if (b.padXPx !== undefined) {
    plaque.paddingLeft = `${b.padXPx}px`
    plaque.paddingRight = `${b.padXPx}px`
  }
  if (b.padYPx !== undefined) {
    plaque.paddingTop = `${b.padYPx}px`
    plaque.paddingBottom = `${b.padYPx}px`
  }
  if (b.minHeightPx !== undefined) plaque.minHeight = `${b.minHeightPx}px`
  if (b.shadow === false) plaque.boxShadow = 'none'

  const body: CSSProperties = {}
  if (b.textSizePx) body.fontSize = `${b.textSizePx}px`
  if (b.lineHeight) body.lineHeight = b.lineHeight
  if (b.letterSpacingPx !== undefined) body.letterSpacing = `${b.letterSpacingPx}px`
  if (b.textWeight) body.fontWeight = BOX_WEIGHTS[b.textWeight]
  if (b.italic !== undefined) body.fontStyle = b.italic ? 'italic' : 'normal'

  const namePlate: CSSProperties = {}
  if (b.namePlateTone || b.namePlateOpacity !== undefined) {
    namePlate.background = toneMix(b.namePlateTone ?? 'bg', b.namePlateOpacity ?? 0.85)
  }
  if (b.namePlateBorderTone) namePlate.borderTopColor = `var(${BOX_TONE_VARS[b.namePlateBorderTone]})`
  if (b.radiusPx !== undefined) namePlate.borderRadius = `${Math.min(b.radiusPx, 16)}px ${Math.min(b.radiusPx, 16)}px 0 0`
  const name: CSSProperties = {}
  if (b.nameSizePx) name.fontSize = `${b.nameSizePx}px`
  if (b.nameWeight) name.fontWeight = BOX_WEIGHTS[b.nameWeight]
  if (b.nameLetterSpacingPx !== undefined) name.letterSpacing = `${b.nameLetterSpacingPx}px`

  return {
    container,
    plaque,
    body,
    bodySized: Boolean(b.textSizePx || b.lineHeight),
    namePlate,
    name,
    nameFontCls: b.nameFont ? resolveTextFontClass(b.nameFont) : undefined,
    namePlateMode: b.namePlate ?? 'tab'
  }
}

// ── WAAPI Prop Animation Tables (zero CSS bloat, 100% cleanly cancelled on unmount) ──

const ENTER_KEYFRAMES: Record<Exclude<StagePropEnterAnim, 'none'>, Keyframe[]> = {
  pop: [
    { opacity: 0, transform: 'scale(0.45)' },
    { opacity: 1, transform: 'scale(1.07)', offset: 0.72 },
    { opacity: 1, transform: 'scale(1)' }
  ],
  drop: [
    { opacity: 0, transform: 'translate3d(0, -48px, 0) scale(0.95)' },
    { opacity: 1, transform: 'translate3d(0, 5px, 0) scale(1.03, 0.96)', offset: 0.78 },
    { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
  ],
  fade: [
    { opacity: 0 },
    { opacity: 1 }
  ],
  slide_left: [
    { opacity: 0, transform: 'translate3d(-60px, 0, 0)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0)' }
  ],
  slide_right: [
    { opacity: 0, transform: 'translate3d(60px, 0, 0)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0)' }
  ],
  slide_up: [
    { opacity: 0, transform: 'translate3d(0, 44px, 0)' },
    { opacity: 1, transform: 'translate3d(0, 0, 0)' }
  ],
  slam: [
    { opacity: 0, transform: 'scale(1.65)' },
    { opacity: 1, transform: 'scale(0.94)', offset: 0.75 },
    { opacity: 1, transform: 'scale(1)' }
  ]
}

const IDLE_SPECS: Record<Exclude<StagePropIdleAnim, 'none'>, { frames: Keyframe[]; duration: number }> = {
  float: {
    frames: [
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(0, -7px, 0)' },
      { transform: 'translate3d(0, 0, 0)' }
    ],
    duration: 2800
  },
  pulse: {
    frames: [
      { transform: 'scale(1)' },
      { transform: 'scale(1.045)' },
      { transform: 'scale(1)' }
    ],
    duration: 1900
  },
  sway: {
    frames: [
      { transform: 'rotate(-2.2deg)' },
      { transform: 'rotate(2.2deg)' },
      { transform: 'rotate(-2.2deg)' }
    ],
    duration: 3200
  },
  wobble: {
    frames: [
      { transform: 'rotate(0deg) translate3d(0, 0, 0)' },
      { transform: 'rotate(-3deg) translate3d(-2px, 0, 0)' },
      { transform: 'rotate(3deg) translate3d(2px, 0, 0)' },
      { transform: 'rotate(0deg) translate3d(0, 0, 0)' }
    ],
    duration: 1500
  }
}

const CUE_SPECS: Record<Exclude<StagePropCueAnim, 'none'>, { frames: Keyframe[]; duration: number }> = {
  shake_light: {
    frames: [
      { transform: 'translate3d(0, 0, 0)' },
      { transform: 'translate3d(-5px, 1px, 0)' },
      { transform: 'translate3d(5px, -1px, 0)' },
      { transform: 'translate3d(-3px, 0, 0)' },
      { transform: 'translate3d(0, 0, 0)' }
    ],
    duration: 360
  },
  shake_heavy: {
    frames: [
      { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
      { transform: 'translate3d(-11px, 4px, 0) rotate(-3deg)' },
      { transform: 'translate3d(11px, -4px, 0) rotate(3deg)' },
      { transform: 'translate3d(-8px, -2px, 0) rotate(-2deg)' },
      { transform: 'translate3d(6px, 2px, 0) rotate(1.5deg)' },
      { transform: 'translate3d(0, 0, 0) rotate(0deg)' }
    ],
    duration: 520
  },
  bounce: {
    frames: [
      { transform: 'translate3d(0, 0, 0) scale(1)' },
      { transform: 'translate3d(0, -18px, 0) scale(1.06, 0.96)', offset: 0.35 },
      { transform: 'translate3d(0, 2px, 0) scale(0.95, 1.05)', offset: 0.68 },
      { transform: 'translate3d(0, -6px, 0) scale(1.02, 0.99)', offset: 0.86 },
      { transform: 'translate3d(0, 0, 0) scale(1)' }
    ],
    duration: 560
  },
  spin: {
    frames: [
      { transform: 'rotate(0deg) scale(1)' },
      { transform: 'rotate(360deg) scale(1.06)', offset: 0.7 },
      { transform: 'rotate(360deg) scale(1)' }
    ],
    duration: 600
  },
  flash: {
    frames: [
      { filter: 'brightness(1)' },
      { filter: 'brightness(2.2)' },
      { filter: 'brightness(1)' }
    ],
    duration: 380
  },
  splat: {
    frames: [
      { transform: 'scale(1, 1)' },
      { transform: 'scale(1.24, 0.76)', offset: 0.32 },
      { transform: 'scale(0.92, 1.09)', offset: 0.66 },
      { transform: 'scale(1, 1)' }
    ],
    duration: 420
  }
}

/** Preset box/look per text style. Font family is kept separate so `format.font` can replace it cleanly. */
const PROP_TEXT_CLASSES: Record<StagePropTextStyle, { box: string; font: string }> = {
  signpost: { box: 'shell-slate border-2 border-accent/65 px-4 py-2.5 text-center text-[15px] font-bold tracking-wide text-ink shadow-2xl', font: 'font-display' },
  comic_shout: { box: 'border-2 border-accent bg-accent text-on-accent px-4 py-2 text-center text-[17px] font-black uppercase tracking-wider shadow-2xl -rotate-2', font: 'font-display' },
  plaque: { box: 'shell-slate border-l-2 border-l-accent px-4 py-2.5 text-[14px] leading-snug text-ink shadow-xl', font: 'font-serif' },
  floating: { box: 'px-2 py-1 text-center text-[18px] font-bold text-ink drop-shadow-lg', font: 'font-display' },
  handwritten: { box: 'shell-slate border border-line/60 px-4 py-2.5 italic text-[14.5px] leading-relaxed text-ink/95 shadow-xl', font: 'font-serif' },
  plain: { box: 'text-center text-[18px] font-bold leading-tight text-ink', font: 'font-display' }
}

const PROP_TONE_VARS: Record<StagePropFillTone, string> = {
  accent: '--color-accent',
  ink: '--color-ink',
  cyan: '--color-tint-cyan',
  alert: '--color-alert',
  ok: '--color-ok',
  amber: '--color-tint-amber',
  bg: '--color-bg'
}

const PROP_WEIGHTS: Record<StagePropFontWeight, number> = { normal: 400, bold: 700, black: 900 }

/** Inline overrides from a prop's editable `format` (theme tone vars only — never raw colors). */
export function stagePropFormatStyle(f?: StagePropTextFormat): CSSProperties {
  if (!f) return {}
  const s: CSSProperties = {}
  if (f.sizePx) s.fontSize = `${f.sizePx}px`
  if (f.weight) s.fontWeight = PROP_WEIGHTS[f.weight]
  if (f.italic !== undefined) s.fontStyle = f.italic ? 'italic' : 'normal'
  if (f.caps !== undefined) s.textTransform = f.caps ? 'uppercase' : 'none'
  if (f.align) s.textAlign = f.align
  if (f.tone) s.color = `var(${PROP_TONE_VARS[f.tone]})`
  if (f.fillTone || f.fillOpacity !== undefined) {
    const op = f.fillOpacity ?? 0.85
    s.background =
      op <= 0 ? 'transparent' : `color-mix(in srgb, var(${PROP_TONE_VARS[f.fillTone ?? 'bg']}) ${Math.round(op * 100)}%, transparent)`
  }
  if (f.borderPx !== undefined || f.borderTone) {
    const w = f.borderPx ?? 2
    s.borderStyle = w > 0 ? 'solid' : 'none'
    s.borderWidth = `${w}px`
    s.borderColor = `var(${PROP_TONE_VARS[f.borderTone ?? 'accent']})`
  }
  if (f.padPx !== undefined) s.padding = `${f.padPx}px`
  if (f.radiusPx !== undefined) s.borderRadius = `${f.radiusPx}px`
  if (f.shadow === false) {
    s.boxShadow = 'none'
    s.filter = 'none'
  } else if (f.shadow === true) {
    s.filter = 'drop-shadow(0 2px 6px color-mix(in srgb, var(--color-bg) 85%, transparent))'
  }
  return s
}

/** Sanitized inline SVG (DOMPurify via `safeSvg`) scaled to its container width; `currentColor` follows the prop tone. */
function StagePropSvg({ markup }: { markup: string }) {
  const hostRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const frag = fitSvg(sanitizeSvg(markup))
    const svgEl = frag.querySelector('svg')
    if (svgEl) {
      svgEl.removeAttribute('height')
      svgEl.setAttribute('width', '100%')
      svgEl.style.display = 'block'
      svgEl.style.height = 'auto'
    }
    host.replaceChildren(frag)
  }, [markup])
  return <div ref={hostRef} className="w-full" />
}

const HOVER_CLASSES: Record<string, string> = {
  lift: 'transition-transform duration-200 hover:-translate-y-1.5 hover:scale-[1.04]',
  glow: 'transition-all duration-200 hover:brightness-115 hover:drop-shadow-[0_0_16px_var(--color-accent)]',
  wobble: 'transition-transform duration-200 hover:rotate-2 hover:scale-[1.03]',
  none: ''
}

function PropItemView({
  prop,
  triggerKey,
  flags,
  editorMode,
  selected,
  stageElRef,
  onInteract,
  onSelect,
  onMoveResize,
  onContextMenu
}: {
  prop: StageProp
  triggerKey?: string | number
  flags: Record<string, string | number | boolean>
  editorMode?: boolean
  selected?: boolean
  stageElRef: React.RefObject<HTMLDivElement | null>
  onInteract?: (prop: StageProp) => void
  onSelect?: (id: string) => void
  onMoveResize?: (id: string, patch: Partial<StageProp>) => void
  onContextMenu?: (e: MouseEvent, prop: StageProp) => void
}) {
  const animRef = useRef<HTMLDivElement>(null)
  const [clickTick, setClickTick] = useState(0)
  const [dragPatch, setDragPatch] = useState<Partial<StageProp> | null>(null)
  const draggingRef = useRef(false)
  const curX = dragPatch?.x ?? prop.x
  const curY = dragPatch?.y ?? prop.y
  const curW = dragPatch?.widthPct ?? prop.widthPct
  const curH = dragPatch?.heightPct ?? prop.heightPct

  useEffect(() => {
    if (!draggingRef.current) setDragPatch(null)
  }, [prop.x, prop.y, prop.widthPct, prop.heightPct])

  // Enter + Cue animations (strictly cleaned up on unmount/retrigger)
  useEffect(() => {
    const el = animRef.current
    if (!el) return
    const active: Animation[] = []
    const sfxCancels: (() => void)[] = []

    if (prop.enterAnim && prop.enterAnim !== 'none') {
      const frames = ENTER_KEYFRAMES[prop.enterAnim]
      if (frames) {
        active.push(el.animate(frames, { duration: prop.enterMs ?? 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }))
      }
    }
    if (prop.cueAnim && prop.cueAnim !== 'none') {
      const spec = CUE_SPECS[prop.cueAnim]
      if (spec) {
        const delay = prop.enterAnim && prop.enterAnim !== 'none' ? Math.min(260, prop.enterMs ?? 240) : 0
        active.push(el.animate(spec.frames, { duration: spec.duration, delay, easing: 'ease-out' }))
      }
    }
    if (!editorMode && prop.cueEffectId) {
      triggerStageEffect(prop.cueEffectId, 'storyboard')
    }
    if (!editorMode && prop.cueSfx?.length) {
      for (const cue of prop.cueSfx) {
        sfxCancels.push(playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs }))
      }
    }

    return () => {
      for (const a of active) a.cancel()
      for (const c of sfxCancels) c()
    }
  }, [prop.id, prop.enterAnim, prop.enterMs, prop.cueAnim, prop.cueEffectId, prop.cueSfx, triggerKey, editorMode])

  // Idle continuous loop (strictly cancelled on unmount/change)
  useEffect(() => {
    const el = animRef.current
    if (!el || !prop.idleAnim || prop.idleAnim === 'none') return
    const spec = IDLE_SPECS[prop.idleAnim]
    if (!spec) return
    const anim = el.animate(spec.frames, {
      duration: spec.duration,
      iterations: Infinity,
      easing: 'ease-in-out'
    })
    return () => anim.cancel()
  }, [prop.idleAnim])

  // Click animation feedback
  useEffect(() => {
    if (!clickTick) return
    const el = animRef.current
    const kind = prop.interaction?.clickAnim
    if (!el || !kind || kind === 'none') return
    const spec = CUE_SPECS[kind]
    if (!spec) return
    const anim = el.animate(spec.frames, { duration: spec.duration, easing: 'ease-out' })
    return () => anim.cancel()
  }, [clickTick, prop.interaction?.clickAnim])

  const startDrag = (e: PointerEvent) => {
    if (!editorMode || e.button !== 0 || !onMoveResize) return
    e.preventDefault()
    e.stopPropagation()
    onSelect?.(prop.id)
    const stageRect = stageElRef.current?.getBoundingClientRect()
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return
    const startX = e.clientX
    const startY = e.clientY
    const originX = curX
    const originY = curY
    let latest: Partial<StageProp> | null = null
    draggingRef.current = true

    const onMove = (ev: globalThis.PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / stageRect.width) * 100
      const dyPct = ((ev.clientY - startY) / stageRect.height) * 100
      let nextX = Math.max(2, Math.min(98, originX + dxPct))
      let nextY = Math.max(2, Math.min(98, originY + dyPct))
      if (!ev.altKey) {
        if (Math.abs(nextX - 50) < 1.8) nextX = 50
        if (Math.abs(nextY - 50) < 1.8) nextY = 50
      }
      latest = { x: Math.round(nextX * 10) / 10, y: Math.round(nextY * 10) / 10 }
      setDragPatch(latest)
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (latest) onMoveResize(prop.id, latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startResize = (e: PointerEvent) => {
    if (!editorMode || e.button !== 0 || !onMoveResize) return
    e.preventDefault()
    e.stopPropagation()
    const stageRect = stageElRef.current?.getBoundingClientRect()
    if (!stageRect || stageRect.width <= 0) return
    const startX = e.clientX
    const startY = e.clientY
    const originW = curW
    const originH = curH ?? 24
    let latest: Partial<StageProp> | null = null
    draggingRef.current = true

    const onMove = (ev: globalThis.PointerEvent) => {
      const dwPct = ((ev.clientX - startX) / stageRect.width) * 100 * 2
      const nextW = Math.max(4, Math.min(95, Math.round((originW + dwPct) * 10) / 10))
      if (prop.kind === 'hotspot' && stageRect.height > 0) {
        const dhPct = ((ev.clientY - startY) / stageRect.height) * 100 * 2
        const nextH = Math.max(4, Math.min(95, Math.round((originH + dhPct) * 10) / 10))
        latest = { widthPct: nextW, heightPct: nextH }
      } else {
        latest = { widthPct: nextW }
      }
      setDragPatch(latest)
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (latest) onMoveResize(prop.id, latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startZoneEdgeResize = (edge: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w', e: PointerEvent) => {
    if (!editorMode || e.button !== 0 || !onMoveResize) return
    e.preventDefault()
    e.stopPropagation()
    const stageRect = stageElRef.current?.getBoundingClientRect()
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return
    const startX = e.clientX
    const startY = e.clientY
    const left0 = curX - curW / 2
    const right0 = curX + curW / 2
    const h0 = curH ?? 24
    const top0 = curY - h0 / 2
    const bottom0 = curY + h0 / 2
    const hasW = edge.includes('w')
    const hasE = edge.includes('e')
    const hasN = edge.includes('n')
    const hasS = edge.includes('s')
    let latest: Partial<StageProp> | null = null
    draggingRef.current = true

    const onMove = (ev: globalThis.PointerEvent) => {
      const dx = ((ev.clientX - startX) / stageRect.width) * 100
      const dy = ((ev.clientY - startY) / stageRect.height) * 100
      let l = left0
      let r = right0
      let t = top0
      let b = bottom0
      if (hasW) l = Math.max(0, Math.min(r - 4, left0 + dx))
      if (hasE) r = Math.min(100, Math.max(l + 4, right0 + dx))
      if (hasN) t = Math.max(0, Math.min(b - 4, top0 + dy))
      if (hasS) b = Math.min(100, Math.max(t + 4, bottom0 + dy))
      const widthPct = Math.round((r - l) * 10) / 10
      const heightPct = Math.round((b - t) * 10) / 10
      const x = Math.round(((l + r) / 2) * 10) / 10
      const y = Math.round(((t + b) / 2) * 10) / 10
      latest = { x, y, widthPct, heightPct }
      setDragPatch(latest)
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (latest) onMoveResize(prop.id, latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const inter = prop.interaction
  const isInteractive = Boolean(inter)
  const displayText = interpolateStoryVars(prop.text ?? '', flags)
  const hoverCaption = interpolateStoryVars(inter?.hoverCaption || prop.label || '', flags).trim()
  const rollBadge = inter?.checkId && (inter.dc ?? 0) > 0
    ? `${inter.checkId} DC ${inter.dc}`
    : inter?.chancePercent
      ? `${inter.chancePercent}%`
      : ''

  const handleRuntimeClick = (e: MouseEvent) => {
    e.stopPropagation()
    if (editorMode) {
      onSelect?.(prop.id)
      return
    }
    if (!inter) return
    if (inter.clickAnim && inter.clickAnim !== 'none') setClickTick((n) => n + 1)
    if (inter.clickEffectId) triggerStageEffect(inter.clickEffectId, 'storyboard')
    if (inter.clickSfx?.length) {
      for (const cue of inter.clickSfx) playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs })
    }
    onInteract?.(prop)
  }

  const textPreset = PROP_TEXT_CLASSES[prop.textStyle ?? 'signpost']
  const isHotspot = prop.kind === 'hotspot'
  const formatStyle = stagePropFormatStyle(prop.format)
  const content =
    isHotspot ? (
      <div
        className={cn(
          'flex h-full w-full items-center justify-center transition-all duration-150',
          editorMode
            ? cn(
                'border-2 border-dashed',
                selected
                  ? 'border-accent bg-accent/18'
                  : 'border-accent/65 bg-accent/8 hover:border-accent hover:bg-accent/15'
              )
            : 'border border-transparent bg-transparent group-hover/prop:border-accent/55 group-hover/prop:bg-accent/10 group-hover/prop:shadow-[0_0_18px_color-mix(in_srgb,var(--color-accent)_30%,transparent)]'
        )}
      >
        {editorMode && (
          <span className="pointer-events-none truncate border border-accent/60 tone-panel-90 px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-8 text-accent">
            {prop.label || 'Click Zone'}
          </span>
        )}
      </div>
    ) : prop.kind === 'text' ? (
      <div
        style={formatStyle}
        className={cn('w-full', textPreset.box, prop.format?.font ? resolveTextFontClass(prop.format.font) : textPreset.font)}
      >
        <Markdown
          text={displayText || prop.label || 'Text'}
          className={prop.format?.sizePx ? '[font-size:inherit] [line-height:1.2]' : undefined}
        />
      </div>
    ) : prop.kind === 'svg' ? (
      <div style={formatStyle} className={cn('w-full', !prop.format?.tone && 'text-accent')}>
        {prop.svg ? (
          <StagePropSvg markup={prop.svg} />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center border border-dashed border-accent/60 font-label text-[9.5px] caps-8 text-accent">
            SVG
          </div>
        )}
      </div>
    ) : (
      <div className="relative flex w-full flex-col items-center">
        {prop.image ? (
          <AssetMedia
            id={prop.image}
            className="h-auto w-full select-none object-contain drop-shadow-2xl"
          />
        ) : (
          <div className="shell-slate flex aspect-square w-full flex-col items-center justify-center gap-1 border border-dashed border-accent/60 p-3 text-accent">
            <ImagePlus className="h-5 w-5" />
            <span className="truncate font-label text-[9.5px] font-bold caps-8">
              {prop.label || 'Pick Prop Art'}
            </span>
          </div>
        )}
        {displayText.trim() && (
          <div className="shell-slate mt-1.5 border-t border-t-accent/70 px-2.5 py-1 text-center font-display text-[12px] font-bold text-ink shadow-lg">
            {displayText}
          </div>
        )}
      </div>
    )

  const hoverCls = !editorMode && isInteractive ? HOVER_CLASSES[inter?.hoverEffect ?? 'lift'] : ''

  return (
    <div
      style={{
        left: `${curX}%`,
        top: `${curY}%`,
        width: `${curW}%`,
        ...(isHotspot ? { height: `${curH ?? 24}%` } : {}),
        opacity: prop.opacity ?? 1,
        transform: `translate(-50%, -50%)${prop.rotationDeg ? ` rotate(${prop.rotationDeg}deg)` : ''}${
          prop.flipX || prop.flipY ? ` scale(${prop.flipX ? -1 : 1}, ${prop.flipY ? -1 : 1})` : ''
        }`
      }}
      onPointerDown={editorMode ? startDrag : undefined}
      onContextMenu={editorMode && onContextMenu ? (e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, prop) } : undefined}
      className={cn(
        'absolute',
        editorMode
          ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
          : isInteractive
            ? 'pointer-events-auto'
            : 'pointer-events-none'
      )}
    >
      <div ref={animRef} className={cn('relative w-full', isHotspot && 'h-full')}>
        {!editorMode && isInteractive ? (
          <button
            type="button"
            onClick={handleRuntimeClick}
            className={cn('group/prop relative block w-full cursor-pointer text-left focus:outline-none', isHotspot && 'h-full', hoverCls)}
          >
            {content}
            {(hoverCaption || rollBadge) && (
              <div
                className={cn(
                  'pointer-events-none flex items-center justify-center gap-1.5 transition-opacity',
                  isHotspot
                    ? 'absolute inset-x-0 bottom-1.5 opacity-0 group-hover/prop:opacity-100'
                    : 'mt-1.5 opacity-90 group-hover/prop:opacity-100'
                )}
              >
                <span className="shell-slate inline-flex items-center gap-1 border-l-2 border-l-accent px-2.5 py-0.5 font-display text-[11.5px] font-bold text-ink shadow-xl group-hover/prop:text-accent">
                  <Sparkles className="h-3 w-3 text-accent" />
                  <span>{hoverCaption}</span>
                  {rollBadge && (
                    <span className="ml-1 border border-accent/45 bg-accent/15 px-1 font-data text-[9.5px] text-accent">
                      {rollBadge}
                    </span>
                  )}
                </span>
              </div>
            )}
          </button>
        ) : (
          <div
            onClick={editorMode ? handleRuntimeClick : undefined}
            className={cn(
              'relative w-full',
              isHotspot && 'h-full',
              editorMode && selected && !isHotspot && 'outline-2 outline-offset-2 outline-accent',
              editorMode && !selected && !isHotspot && 'hover:outline-1 hover:outline-dashed hover:outline-accent/70'
            )}
          >
            {content}
            {editorMode && isInteractive && (
              <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 border border-accent bg-accent px-1.5 py-px font-label text-[8.5px] font-bold caps-8 text-on-accent shadow">
                <Sparkles className="h-2.5 w-2.5" />
                {inter?.mode === 'branch' ? 'Choice' : inter?.mode === 'agent_action' ? 'DM Action' : 'FX Click'}
              </span>
            )}
            {editorMode && selected && isHotspot && (
              <>
                {(
                  [
                    { id: 'nw', cls: '-left-1.5 -top-1.5 cursor-nwse-resize' },
                    { id: 'n', cls: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'ne', cls: '-right-1.5 -top-1.5 cursor-nesw-resize' },
                    { id: 'e', cls: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
                    { id: 'se', cls: '-right-1.5 -bottom-1.5 cursor-nwse-resize' },
                    { id: 's', cls: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'sw', cls: '-left-1.5 -bottom-1.5 cursor-nesw-resize' },
                    { id: 'w', cls: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' }
                  ] as const
                ).map((h) => (
                  <div
                    key={h.id}
                    title="Drag to shape click zone"
                    onPointerDown={(e) => startZoneEdgeResize(h.id, e)}
                    className={cn('absolute h-3 w-3 border border-bg bg-accent shadow', h.cls)}
                  />
                ))}
              </>
            )}
            {editorMode && selected && !isHotspot && (
              <div
                title="Drag to resize prop"
                onPointerDown={startResize}
                className="absolute -bottom-2 -right-2 h-4 w-4 border border-bg bg-accent shadow cursor-nwse-resize"
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Renders free-placed Stage Props (images, text signs/callouts, animated gags, and
 * clickable image-wrapped choices) for a specific z-band (`behind_cast`, `over_cast`, `over_ui`).
 */
function hotspotPolygonOf(prop: StageProp): { x: number; y: number }[] {
  if (prop.points && prop.points.length >= 3) return prop.points
  const hw = prop.widthPct / 2
  const hh = (prop.heightPct ?? 24) / 2
  return [
    { x: Math.max(0, prop.x - hw), y: Math.max(0, prop.y - hh) },
    { x: Math.min(100, prop.x + hw), y: Math.max(0, prop.y - hh) },
    { x: Math.min(100, prop.x + hw), y: Math.min(100, prop.y + hh) },
    { x: Math.max(0, prop.x - hw), y: Math.min(100, prop.y + hh) }
  ]
}

function polygonCentroid(pts: readonly { x: number; y: number }[]): { x: number; y: number } {
  if (!pts.length) return { x: 50, y: 50 }
  let sx = 0
  let sy = 0
  for (const p of pts) {
    sx += p.x
    sy += p.y
  }
  return {
    x: Math.round((sx / pts.length) * 10) / 10,
    y: Math.round((sy / pts.length) * 10) / 10
  }
}

function StageHotspotPolygon({
  prop,
  flags,
  editorMode,
  selected,
  stageElRef,
  onInteract,
  onSelect,
  onMoveResize,
  onContextMenu,
  vfxHostRef
}: {
  prop: StageProp
  flags: Record<string, string | number | boolean>
  editorMode: boolean
  selected: boolean
  stageElRef: React.RefObject<HTMLDivElement | null>
  onInteract?: (prop: StageProp) => void
  onSelect?: (id: string) => void
  onMoveResize?: (id: string, patch: Partial<StageProp>) => void
  onContextMenu?: (e: MouseEvent, prop: StageProp) => void
  vfxHostRef?: React.RefObject<VfxHostHandle | null>
}) {
  const [hovered, setHovered] = useState(false)
  const [dragPts, setDragPts] = useState<{ x: number; y: number }[] | null>(null)
  const draggingRef = useRef(false)
  const basePts = hotspotPolygonOf(prop)
  const pts = dragPts ?? basePts
  const center = polygonCentroid(pts)

  // Clear local optimistic points once persisted prop updates arrive (when not actively dragging)
  useEffect(() => {
    if (!draggingRef.current) setDragPts(null)
  }, [prop.points, prop.x, prop.y, prop.widthPct, prop.heightPct])
  const inter = prop.interaction
  const isInteractive = Boolean(inter)
  const hoverCaption = interpolateStoryVars(inter?.hoverCaption || prop.label || '', flags).trim()
  const rollBadge =
    inter?.checkId && (inter.dc ?? 0) > 0
      ? `DC ${inter.dc}`
      : inter?.chancePercent && inter.chancePercent > 0
        ? `${inter.chancePercent}%`
        : null

  const commitPoints = (nextPts: { x: number; y: number }[]) => {
    if (!onMoveResize) return
    const c = polygonCentroid(nextPts)
    const xs = nextPts.map((p) => p.x)
    const ys = nextPts.map((p) => p.y)
    const widthPct = Math.max(4, Math.min(95, Math.round((Math.max(...xs) - Math.min(...xs)) * 10) / 10))
    const heightPct = Math.max(4, Math.min(95, Math.round((Math.max(...ys) - Math.min(...ys)) * 10) / 10))
    onMoveResize(prop.id, { points: nextPts, x: c.x, y: c.y, widthPct, heightPct })
  }

  const startDragPolygon = (e: PointerEvent) => {
    if (!editorMode || e.button !== 0 || !onMoveResize) return
    e.preventDefault()
    e.stopPropagation()
    onSelect?.(prop.id)
    const rect = stageElRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const startX = e.clientX
    const startY = e.clientY
    const origin = pts.map((p) => ({ ...p }))
    let latest: { x: number; y: number }[] | null = null
    draggingRef.current = true
    const onMove = (ev: globalThis.PointerEvent) => {
      const dx = ((ev.clientX - startX) / rect.width) * 100
      const dy = ((ev.clientY - startY) / rect.height) * 100
      latest = origin.map((p) => ({
        x: Math.round(Math.max(0, Math.min(100, p.x + dx)) * 10) / 10,
        y: Math.round(Math.max(0, Math.min(100, p.y + dy)) * 10) / 10
      }))
      setDragPts(latest)
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (latest) commitPoints(latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startDragVertex = (idx: number, e: PointerEvent) => {
    if (!editorMode || e.button !== 0 || !onMoveResize) return
    e.preventDefault()
    e.stopPropagation()
    onSelect?.(prop.id)
    const rect = stageElRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const origin = pts.map((p) => ({ ...p }))
    let latest: { x: number; y: number }[] | null = null
    draggingRef.current = true
    const onMove = (ev: globalThis.PointerEvent) => {
      const nx = Math.round(Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100)) * 10) / 10
      const ny = Math.round(Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100)) * 10) / 10
      latest = origin.map((p, i) => (i === idx ? { x: nx, y: ny } : p))
      setDragPts(latest)
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (latest) commitPoints(latest)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const insertVertexAfter = (idx: number, e: MouseEvent) => {
    if (!editorMode) return
    e.preventDefault()
    e.stopPropagation()
    const a = pts[idx]
    const b = pts[(idx + 1) % pts.length]
    const mid = {
      x: Math.round(((a.x + b.x) / 2) * 10) / 10,
      y: Math.round(((a.y + b.y) / 2) * 10) / 10
    }
    const next = [...pts.slice(0, idx + 1), mid, ...pts.slice(idx + 1)]
    setDragPts(next)
    commitPoints(next)
  }

  const removeVertex = (idx: number, e: MouseEvent) => {
    if (!editorMode || pts.length <= 3) return
    e.preventDefault()
    e.stopPropagation()
    const next = pts.filter((_, i) => i !== idx)
    setDragPts(next)
    commitPoints(next)
  }

  const handleRuntimeClick = (e: MouseEvent) => {
    e.stopPropagation()
    if (editorMode) {
      onSelect?.(prop.id)
      return
    }
    if (!inter) return
    if (inter.clickEffectId) triggerStageEffect({ id: inter.clickEffectId })
    if (inter.clickVfxId && vfxHostRef?.current) {
      const sz = vfxHostRef.current.getSize()
      vfxHostRef.current.playPrefab(inter.clickVfxId, {
        origin: { x: (center.x / 100) * sz.width, y: (center.y / 100) * sz.height },
        scale: prop.vfxScale ?? 1,
        intensity: prop.vfxIntensity ?? 1
      })
    }
    if (inter.clickSfx?.length) {
      for (const cue of inter.clickSfx) playSfx(cue.trackId, { volume: cue.volume, delayMs: cue.delayMs })
    }
    onInteract?.(prop)
  }

  const pointsAttr = pts.map((p) => `${p.x},${p.y}`).join(' ')

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <polygon
          points={pointsAttr}
          onPointerDown={editorMode ? startDragPolygon : undefined}
          onClick={!editorMode && isInteractive ? handleRuntimeClick : undefined}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onContextMenu={editorMode && onContextMenu ? (e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e, prop) } : undefined}
          className={cn(
            'transition-[fill,stroke] duration-100',
            editorMode
              ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
              : isInteractive
                ? 'pointer-events-auto cursor-pointer'
                : 'pointer-events-none'
          )}
          style={{
            fill: editorMode
              ? selected
                ? 'color-mix(in srgb, var(--color-accent) 22%, transparent)'
                : 'color-mix(in srgb, var(--color-accent) 10%, transparent)'
              : hovered
                ? 'color-mix(in srgb, var(--color-accent) 14%, transparent)'
                : 'transparent',
            stroke: editorMode
              ? 'var(--color-accent)'
              : hovered
                ? 'color-mix(in srgb, var(--color-accent) 75%, transparent)'
                : 'transparent',
            strokeWidth: editorMode ? (selected ? 2 : 1.5) : 1.5,
            strokeDasharray: editorMode ? '6 4' : undefined,
            vectorEffect: 'non-scaling-stroke'
          }}
        />
      </svg>

      {/* Editor vertex handles (drag to reshape, double-click / right-click to delete) + edge midpoint '+' handles */}
      {editorMode && selected && (
        <>
          {pts.map((p, idx) => {
            const next = pts[(idx + 1) % pts.length]
            const mx = (p.x + next.x) / 2
            const my = (p.y + next.y) / 2
            return (
              <div key={`edge-${idx}`}>
                <button
                  type="button"
                  title="Click to add a vertex on this edge"
                  onClick={(e) => insertVertexAfter(idx, e)}
                  style={{ left: `${mx}%`, top: `${my}%` }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center rounded-full border border-accent bg-bg/95 font-ui text-[10px] leading-none text-accent hover:scale-125 hover:bg-accent hover:text-on-accent cursor-pointer"
                >
                  +
                </button>
                <div
                  title={pts.length > 3 ? 'Drag to move vertex · Double-click or right-click to remove' : 'Drag to move vertex'}
                  onPointerDown={(e) => startDragVertex(idx, e)}
                  onDoubleClick={(e) => removeVertex(idx, e)}
                  onContextMenu={(e) => removeVertex(idx, e)}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border-2 border-bg bg-accent shadow cursor-move hover:scale-125"
                />
              </div>
            )
          })}
        </>
      )}

      {/* Editor label badge or Runtime hover caption centered on the polygon */}
      {(editorMode || (hovered && (hoverCaption || rollBadge))) && (
        <div
          style={{ left: `${center.x}%`, top: `${center.y}%` }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
        >
          <span className="shell-slate inline-flex items-center gap-1 border-l-2 border-l-accent px-2 py-0.5 font-display text-[11px] font-bold text-ink shadow-xl">
            <Sparkles className="h-3 w-3 text-accent" />
            <span>{editorMode ? (prop.label || 'Click Polygon') : hoverCaption}</span>
            {!editorMode && rollBadge && (
              <span className="ml-1 border border-accent/45 bg-accent/15 px-1 font-data text-[9.5px] text-accent">
                {rollBadge}
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  )
}

export function StagePropsLayer({
  props,
  zBand,
  triggerKey,
  flags = {},
  editorMode = false,
  selectedPropId = null,
  onInteract,
  onSelectProp,
  onMoveResizeProp,
  onContextMenuProp,
  className
}: {
  props?: readonly StageProp[] | null
  zBand: StagePropZBand
  triggerKey?: string | number
  flags?: Record<string, string | number | boolean>
  editorMode?: boolean
  selectedPropId?: string | null
  onInteract?: (prop: StageProp) => void
  onSelectProp?: (id: string) => void
  onMoveResizeProp?: (id: string, patch: Partial<StageProp>) => void
  onContextMenuProp?: (e: MouseEvent, prop: StageProp) => void
  className?: string
}) {
  const layerRef = useRef<HTMLDivElement>(null)
  const vfxHostRef = useRef<VfxHostHandle>(null)
  const visible = (props ?? []).filter((p) => {
    if (p.zBand !== zBand) return false
    if (editorMode) return true
    if (p.requireFlag && !flags[p.requireFlag]) return false
    if (p.hiddenIfFlag && Boolean(flags[p.hiddenIfFlag])) return false
    return true
  })

  const loopingVfx = useMemo<VfxLoopingSpec[]>(
    () =>
      visible
        .filter((p) => Boolean(p.vfxPrefabId))
        .map((p) => ({
          key: `prop:${p.id}:${p.vfxPrefabId}`,
          prefabId: p.vfxPrefabId!,
          intensity: p.vfxIntensity ?? 1,
          scale: p.vfxScale ?? 1,
          normX: p.x / 100,
          normY: p.y / 100
        })),
    [visible]
  )

  const hasAnyVfx = visible.some((p) => p.vfxPrefabId || p.cueVfxId || p.interaction?.clickVfxId)

  // Fire per-prop one-shot cueVfxId when triggerKey changes
  useEffect(() => {
    const host = vfxHostRef.current
    if (!host) return
    const { width, height } = host.getSize()
    for (const p of visible) {
      if (!p.cueVfxId) continue
      host.playPrefab(p.cueVfxId, {
        origin: { x: (p.x / 100) * width, y: (p.y / 100) * height },
        scale: p.vfxScale ?? 1,
        intensity: p.vfxIntensity ?? 1
      })
    }
  }, [triggerKey])

  const handlePropInteract = useCallback(
    (prop: StageProp) => {
      if (prop.interaction?.clickVfxId && vfxHostRef.current) {
        const { width, height } = vfxHostRef.current.getSize()
        vfxHostRef.current.playPrefab(prop.interaction.clickVfxId, {
          origin: { x: (prop.x / 100) * width, y: (prop.y / 100) * height },
          scale: prop.vfxScale ?? 1,
          intensity: prop.vfxIntensity ?? 1
        })
      }
      onInteract?.(prop)
    },
    [onInteract]
  )

  if (!visible.length) return null

  return (
    <div ref={layerRef} className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {visible.map((prop) =>
        prop.kind === 'hotspot' ? (
          <StageHotspotPolygon
            key={prop.id}
            prop={prop}
            flags={flags}
            editorMode={editorMode}
            selected={selectedPropId === prop.id}
            stageElRef={layerRef}
            onInteract={handlePropInteract}
            onSelect={onSelectProp}
            onMoveResize={onMoveResizeProp}
            onContextMenu={onContextMenuProp}
            vfxHostRef={vfxHostRef}
          />
        ) : (
          <PropItemView
            key={prop.id}
            prop={prop}
            triggerKey={triggerKey}
            flags={flags}
            editorMode={editorMode}
            selected={selectedPropId === prop.id}
            stageElRef={layerRef}
            onInteract={handlePropInteract}
            onSelect={onSelectProp}
            onMoveResize={onMoveResizeProp}
            onContextMenu={onContextMenuProp}
          />
        )
      )}
      {hasAnyVfx && <PixiVfxHost ref={vfxHostRef} looping={loopingVfx} className="z-10" />}
    </div>
  )
}

/**
 * Universal click handler for interactive Stage Props (`branch` choices with optional
 * skill check / chance roll, `trigger_fx` gags/inspections, and `agent_action` DM handoffs).
 * Works identically across every Storyboard stage node.
 */
export function useStagePropHandler(stageProps: StageProps): (prop: StageProp) => void {
  const { node, engine: vm, world, isStandalone, save, playerSheet, mergedFlags } = stageProps

  return useCallback(
    (prop: StageProp) => {
      void (async () => {
        const inter = prop.interaction
        if (!inter) return
        const label = interpolateStoryVars(inter.hoverCaption || prop.label || prop.text || 'Prop', mergedFlags).trim()

        let passed = true
        let rollNote = ''
        if (inter.checkId && (inter.dc ?? 0) > 0) {
          const res = await engine('storyboards.rollCheck', {
            world: isStandalone ? '' : world,
            actorSheet: playerSheet ?? '',
            checkId: inter.checkId,
            dc: inter.dc!
          }).catch(() => null)
          if (res) {
            passed = res.passed
            rollNote = ` (${res.label} check: ${res.total} vs DC ${res.dc} — ${passed ? 'Passed' : 'Failed'})`
          }
        } else if (inter.chancePercent && inter.chancePercent > 0) {
          const roll = 1 + Math.floor(Math.random() * 100)
          passed = roll <= inter.chancePercent
          rollNote = ` (${inter.chancePercent}% chance: rolled ${roll}% — ${passed ? 'Passed' : 'Failed'})`
        }

        if (passed && inter.mutations?.length) {
          if (isStandalone) {
            applyStandaloneFlagMutations(inter.mutations, vm.setFlagValue)
          } else {
            await engine('worlds.applyMutations', {
              world,
              mutations: inter.mutations,
              actorSheet: playerSheet
            }).catch(failed('Could not apply prop outcome'))
          }
        }

        if (inter.mode === 'trigger_fx') {
          vm.recordBeat(`**${node.title}** — Interacted with "${label}"${rollNote}`)
          if (inter.stayOnStage === false) vm.advanceFromStage(node, 'next', passed ? 'pass' : 'fail')
          return
        }

        if (inter.mode === 'agent_action') {
          const actionText =
            interpolateStoryVars(inter.actionText || '', mergedFlags).trim() || `Interacts with "${label}"`
          const varName = node.data.varName?.trim() || 'own_words'
          vm.setFlagValue(varName, actionText)
          vm.recordBeat(`**${node.title}** — ${actionText}${rollNote}`)
          if (inter.stayOnStage) return
          const edges = vm.getSnapshot().board?.edges ?? []
          if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'improv')) {
            vm.advanceFromStage(node, 'improv')
            return
          }
          if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === 'next')) {
            vm.advanceFromStage(node, 'next')
            return
          }
          if (!isStandalone) {
            vm.completeForHandoff()
            useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
            sendParleyToChat({
              npcSheet: null,
              npcName: node.title || 'Stage Direction',
              worldId: world,
              saveId: save?.id ?? null,
              playerSheet,
              said: actionText,
              flags: mergedFlags
            })
            return
          }
          vm.completeAndExit()
          return
        }

        // mode === 'branch'
        vm.recordBeat(`**${node.title}** — Chose "${label}"${rollNote}`)
        if (inter.stayOnStage) return
        const hasRoll = Boolean((inter.checkId && (inter.dc ?? 0) > 0) || (inter.chancePercent && inter.chancePercent > 0))
        const portId = hasRoll ? `prop:${prop.id}:${passed ? 'pass' : 'fail'}` : `prop:${prop.id}`
        const edges = vm.getSnapshot().board?.edges ?? []
        if (edges.some((e) => e.fromNodeId === node.id && e.fromPort === portId)) {
          vm.advanceFromStage(node, portId, passed ? 'pass' : 'fail')
        } else {
          vm.advanceFromStage(node, 'next', passed ? 'pass' : 'fail')
        }
      })()
    },
    [node, vm, world, isStandalone, save?.id, playerSheet, mergedFlags]
  )
}
