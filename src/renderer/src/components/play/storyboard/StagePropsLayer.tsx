import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { ImagePlus, Sparkles } from 'lucide-react'
import {
  interpolateStoryVars,
  type StageProp,
  type StagePropCueAnim,
  type StagePropEnterAnim,
  type StagePropIdleAnim,
  type StagePropTextStyle,
  type StagePropZBand,
  type StageTextLayout
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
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

const PROP_TEXT_CLASSES: Record<StagePropTextStyle, string> = {
  signpost: 'shell-slate border-2 border-accent/65 px-4 py-2.5 text-center font-display text-[15px] font-bold tracking-wide text-ink shadow-2xl',
  comic_shout: 'border-2 border-accent bg-accent text-on-accent px-4 py-2 text-center font-display text-[17px] font-black uppercase tracking-wider shadow-2xl -rotate-2',
  plaque: 'shell-slate border-l-2 border-l-accent px-4 py-2.5 font-serif text-[14px] leading-snug text-ink shadow-xl',
  floating: 'px-2 py-1 text-center font-display text-[18px] font-bold text-ink drop-shadow-lg',
  handwritten: 'shell-slate border border-line/60 px-4 py-2.5 font-serif italic text-[14.5px] leading-relaxed text-ink/95 shadow-xl'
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
    const originX = prop.x
    const originY = prop.y

    const onMove = (ev: globalThis.PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / stageRect.width) * 100
      const dyPct = ((ev.clientY - startY) / stageRect.height) * 100
      let nextX = Math.max(2, Math.min(98, originX + dxPct))
      let nextY = Math.max(2, Math.min(98, originY + dyPct))
      if (!ev.altKey) {
        if (Math.abs(nextX - 50) < 1.8) nextX = 50
        if (Math.abs(nextY - 50) < 1.8) nextY = 50
      }
      onMoveResize(prop.id, { x: Math.round(nextX * 10) / 10, y: Math.round(nextY * 10) / 10 })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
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
    const originW = prop.widthPct

    const onMove = (ev: globalThis.PointerEvent) => {
      const dwPct = ((ev.clientX - startX) / stageRect.width) * 100 * 2
      const nextW = Math.max(4, Math.min(95, Math.round((originW + dwPct) * 10) / 10))
      onMoveResize(prop.id, { widthPct: nextW })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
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

  const content =
    prop.kind === 'text' ? (
      <div className={cn('w-full', PROP_TEXT_CLASSES[prop.textStyle ?? 'signpost'])}>
        <Markdown text={displayText || prop.label || 'Text'} />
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
        left: `${prop.x}%`,
        top: `${prop.y}%`,
        width: `${prop.widthPct}%`,
        opacity: prop.opacity ?? 1,
        transform: `translate(-50%, -50%)${prop.rotationDeg ? ` rotate(${prop.rotationDeg}deg)` : ''}`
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
      <div ref={animRef} className="relative w-full">
        {!editorMode && isInteractive ? (
          <button
            type="button"
            onClick={handleRuntimeClick}
            className={cn('group/prop relative block w-full cursor-pointer text-left focus:outline-none', hoverCls)}
          >
            {content}
            {(hoverCaption || rollBadge) && (
              <div className="pointer-events-none mt-1.5 flex items-center justify-center gap-1.5 opacity-90 transition-opacity group-hover/prop:opacity-100">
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
              editorMode && selected && 'outline-2 outline-offset-2 outline-accent',
              editorMode && !selected && 'hover:outline-1 hover:outline-dashed hover:outline-accent/70'
            )}
          >
            {content}
            {editorMode && isInteractive && (
              <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 border border-accent bg-accent px-1.5 py-px font-label text-[8.5px] font-bold caps-8 text-on-accent shadow">
                <Sparkles className="h-2.5 w-2.5" />
                {inter?.mode === 'branch' ? 'Choice' : inter?.mode === 'agent_action' ? 'DM Action' : 'FX Click'}
              </span>
            )}
            {editorMode && selected && (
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
        origin: { x: (p.x / 100) * width, y: (p.y / 100) * height }
      })
    }
  }, [triggerKey])

  const handlePropInteract = useCallback(
    (prop: StageProp) => {
      if (prop.interaction?.clickVfxId && vfxHostRef.current) {
        const { width, height } = vfxHostRef.current.getSize()
        vfxHostRef.current.playPrefab(prop.interaction.clickVfxId, {
          origin: { x: (prop.x / 100) * width, y: (prop.y / 100) * height }
        })
      }
      onInteract?.(prop)
    },
    [onInteract]
  )

  if (!visible.length) return null

  return (
    <div ref={layerRef} className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      {visible.map((prop) => (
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
      ))}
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
