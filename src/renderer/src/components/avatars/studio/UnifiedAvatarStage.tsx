import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  Bot,
  ClipboardPaste,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  ImagePlus,
  Images,
  RotateCcw,
  Sparkles,
  Trash2
} from 'lucide-react'
import { panFramingByPixels, zoomFramingAtPoint, type AvatarFraming } from '@shared/avatars'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { cn } from '../../../lib/cn'
import { ANY_STATE, keySpec, PAN_HOLD_KEY, registerKeybindGroup, registerKeybinds, useKeyActions, useKeyHeld } from '../../../store/keybinds'

registerKeybindGroup({ id: 'avatar', title: 'Avatar studio', order: 62 })
registerKeybinds([
  { id: 'avatar.prevState', group: 'avatar', label: 'Previous state (second key)', hint: 'Also steps to the previous avatar state.', defaultSpec: keySpec('BracketLeft') },
  { id: 'avatar.nextState', group: 'avatar', label: 'Next state (second key)', hint: 'Also steps to the next avatar state.', defaultSpec: keySpec('BracketRight') },
  { id: 'avatar.flipX', group: 'avatar', label: 'Mirror across', hint: 'Mirrors the avatar left to right.', defaultSpec: keySpec('H') },
  { id: 'avatar.flipY', group: 'avatar', label: 'Mirror up and down', hint: 'Mirrors the avatar top to bottom.', defaultSpec: keySpec('V') },
  { id: 'avatar.resetView', group: 'avatar', label: 'Reset the view (second key)', hint: 'Also resets the avatar stage camera.', defaultSpec: keySpec('R') },
  { id: 'avatar.dialogue', group: 'avatar', label: 'Show dialogue', hint: 'Shows or hides the dialogue preview.', defaultSpec: keySpec('D') },
  { id: 'avatar.generate', group: 'avatar', label: 'Generate for this state', hint: 'Generates a picture for the shown avatar state.', defaultSpec: keySpec('G') },
  { id: 'avatar.states', group: 'avatar', label: 'States panel', hint: 'Opens or closes the states panel.', defaultSpec: keySpec('1') },
  { id: 'avatar.inspector', group: 'avatar', label: 'Inspector', hint: 'Opens or closes the inspector.', defaultSpec: keySpec('2') },
  { id: 'avatar.agent', group: 'avatar', label: 'Agent', hint: 'Opens or closes the agent panel.', defaultSpec: keySpec('4') }
])
import { addPaths, onlyKinds } from '../../../lib/importFiles'
import { useFileDrop } from '../../../lib/useFileDrop'
import { toast } from '../../../store/toasts'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { TilePicker } from '../../game/TilePicker'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../../nodeGraph'
import { StageBackdrop } from '../../play/stageVisuals'
import { Button, DropOverlay, Input, openMenu } from '../../ui'
import { pickPicture } from '../../data/PicturePicker'
import { LiveAvatar } from '../LiveAvatar'
import { useStagePreview } from './useStagePreview'
import { UnifiedStateCards } from './UnifiedStateCards'
import { InspectorToggles, UnifiedStateInspector, type InspectorView, type StageSlot } from './UnifiedStateInspector'
import { BASE_STATE, type UnifiedAvatarStudio } from './useUnifiedAvatarStudio'

const EMPTY_EFFECTS: VisualEffectInstance[] = []

let copiedStatePatch: { picture?: string; framing: AvatarFraming } | null = null

export interface UnifiedStageSlates {
  statesOpen: boolean
  setStatesOpen: (open: boolean) => void
  inspectorOpen: boolean
  setInspectorOpen: (open: boolean) => void
  showDialogue?: boolean
  setShowDialogue?: (show: boolean) => void
}

export function UnifiedAvatarStage({
  st,
  onSelect,
  slates,
  storagePrefix,
  onToggleAgent,
  extraMediaActions,
  headerLeft,
  headerRight
}: {
  st: UnifiedAvatarStudio
  onSelect: (key: string) => void
  slates: UnifiedStageSlates
  storagePrefix: string
  onToggleAgent?: () => void
  extraMediaActions?: ReactNode
  headerLeft?: ReactNode
  headerRight?: ReactNode
}) {
  const { avatar, title, activeState, activePose, isBase, activeMediaId, effectiveFraming, hasCrop, hasVisual, readOnly } = st
  const avatarTarget = `unified-avatar-stage:${avatar.id}`
  const preview = useStagePreview(avatarTarget, st.editingPoseKey)
  const [view, setView] = useState<InspectorView>('media')
  const [tileOpen, setTileOpen] = useState(false)
  const [slot, setSlot] = useState<StageSlot>('center')
  const [sampleLine, setSampleLine] = useState('')
  const [backdrop, setBackdrop] = useState<string | null>(null)
  const [vfxId, setVfxId] = useState('')
  const [vfxTick, setVfxTick] = useState(0)
  const [camZoom, setCamZoom] = useState(1)
  const [camPan, setCamPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState<'none' | 'framing' | 'stage'>('none')
  const [spacePanning, setSpacePanning] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)

  const select = (key: string) => {
    onSelect(key)
    preview.show(key === BASE_STATE ? '' : key)
  }

  const resetCamera = useCallback(() => {
    setCamZoom(1)
    setCamPan({ x: 0, y: 0 })
  }, [])

  const fileDrop = useFileDrop((paths) => {
    if (readOnly || !paths.length || !st.supportsMedia) return
    void addPaths(paths.slice(0, 1)).then((added) => {
      const fit = onlyKinds(added, ['image', 'video'], 'an avatar state')
      if (!fit[0]?.id) return
      st.assignAsset(activeState.key, fit[0].id)
      toast.success('State media updated', `Assigned "${fit[0].name}" to ${activeState.label}.`)
    })
  })

  const latest = useRef({ st, select, slates, onToggleAgent, resetCamera, spacePanning })
  latest.current = { st, select, slates, onToggleAgent, resetCamera, spacePanning }

  useKeyHeld(PAN_HOLD_KEY, setSpacePanning)
  const stepState = (by: number) => {
    const { st: s, select: pick } = latest.current
    const list = s.stateList
    const idx = list.findIndex((x) => x.key === s.activeState.key)
    pick(list[(idx + by + list.length) % list.length].key)
  }
  const zoomBy = (by: number) => setCamZoom((z) => Math.min(3, Math.max(0.4, Math.round((z + by) * 100) / 100)))
  const now = () => latest.current
  useKeyActions([
    ...['viewer.prev', 'avatar.prevState'].map((id) => ({ id, state: ANY_STATE, run: () => stepState(-1) })),
    ...['viewer.next', 'avatar.nextState'].map((id) => ({ id, state: ANY_STATE, run: () => stepState(1) })),
    { id: 'avatar.flipX', state: ANY_STATE, when: () => now().st.supportsFraming, run: () => now().st.toggleFlipX() },
    { id: 'avatar.flipY', state: ANY_STATE, when: () => now().st.supportsFraming, run: () => now().st.toggleFlipY() },
    ...['canvas.fit', 'avatar.resetView'].map((id) => ({ id, state: ANY_STATE, run: () => now().resetCamera() })),
    ...['canvas.zoomIn', 'canvas.zoomInShift'].map((id) => ({ id, state: ANY_STATE, run: () => zoomBy(0.15) })),
    { id: 'canvas.zoomOut', state: ANY_STATE, run: () => zoomBy(-0.15) },
    { id: 'avatar.dialogue', state: ANY_STATE, run: () => now().slates.setShowDialogue?.(!now().slates.showDialogue) },
    { id: 'avatar.generate', state: ANY_STATE, when: () => now().st.supportsMedia, run: () => void now().st.generateFor(now().st.activeState.key, now().st.activeState.label) },
    { id: 'avatar.states', state: ANY_STATE, run: () => now().slates.setStatesOpen(!now().slates.statesOpen) },
    { id: 'avatar.inspector', state: ANY_STATE, run: () => now().slates.setInspectorOpen(!now().slates.inspectorOpen) },
    { id: 'avatar.agent', state: ANY_STATE, when: () => Boolean(now().onToggleAgent), run: () => now().onToggleAgent?.() }
  ])

  // Wheel: over portrait frame -> live crop zoom; with Space or outside frame -> outer stage zoom
  const onWheel = (e: WheelEvent) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    e.preventDefault()
    const { st: s, spacePanning: isSpace } = latest.current
    const frameEl = frameRef.current
    const frameRect = frameEl?.getBoundingClientRect()
    const overFrame = Boolean(
      frameRect &&
        e.clientX >= frameRect.left &&
        e.clientX <= frameRect.right &&
        e.clientY >= frameRect.top &&
        e.clientY <= frameRect.bottom
    )
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12

    if (overFrame && !isSpace && s.supportsFraming && !s.readOnly && s.hasVisual && frameRect) {
      const ox = e.clientX - (frameRect.left + frameRect.width / 2)
      const oy = e.clientY - (frameRect.top + frameRect.height / 2)
      const next = zoomFramingAtPoint(s.effectiveFraming, factor, ox, oy, frameRect.width, frameRect.height)
      s.setFraming(next)
      return
    }

    const rect = stageRef.current?.getBoundingClientRect()
    setCamZoom((prevZoom) => {
      const nextZoom = Math.max(0.5, Math.min(4, Math.round(prevZoom * factor * 100) / 100))
      if (rect && nextZoom !== prevZoom) {
        const cx = e.clientX - (rect.left + rect.width / 2)
        const cy = e.clientY - (rect.top + rect.height / 2)
        const ratio = nextZoom / prevZoom
        setCamPan((p) => ({ x: Math.round(cx - (cx - p.x) * ratio), y: Math.round(cy - (cy - p.y) * ratio) }))
      }
      return nextZoom
    })
  }

  const wheelRef = useRef(onWheel)
  wheelRef.current = onWheel
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const wheel = (e: WheelEvent) => wheelRef.current(e)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  // Pointer drag: inside portrait frame -> direct live crop pan; Space or outside frame -> outer stage pan
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], button, input, textarea')) return
    if (e.button !== 0 && e.button !== 1) return
    e.preventDefault()

    const frameRect = frameRef.current?.getBoundingClientRect()
    const overFrame = Boolean(
      frameRect &&
        e.clientX >= frameRect.left &&
        e.clientX <= frameRect.right &&
        e.clientY >= frameRect.top &&
        e.clientY <= frameRect.bottom
    )
    const sx = e.clientX
    const sy = e.clientY

    if (e.button === 0 && overFrame && !spacePanning && st.supportsFraming && !readOnly && hasVisual && frameRect) {
      const startFraming = { ...effectiveFraming }
      setDragging('framing')
      const onMove = (ev: PointerEvent) => {
        const next = panFramingByPixels(startFraming, ev.clientX - sx, ev.clientY - sy, frameRect.width, frameRect.height)
        latest.current.st.setFraming(next)
      }
      const onUp = () => {
        setDragging('none')
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
      return
    }

    const ox = camPan.x
    const oy = camPan.y
    setDragging('stage')
    const onMove = (ev: PointerEvent) => setCamPan({ x: Math.round(ox + (ev.clientX - sx)), y: Math.round(oy + (ev.clientY - sy)) })
    const onUp = () => {
      setDragging('none')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const pickBackdrop = () =>
    void pickPicture(backdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then((r) => r && setBackdrop(r.id))

  const onContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    const key = activeState.key
    const label = activeState.label
    openMenu(e, `${title} · ${label}`, [
      ...(st.supportsMedia && !readOnly
        ? [
            { label: 'Pick Vault Media (Img / GIF / SVG / Video)…', icon: <Images />, onSelect: () => void st.pickMediaFor(key, label) },
            { label: 'Import Media from Disk…', icon: <ImagePlus />, onSelect: () => void st.importDiskFor(key, label) },
            { label: 'Slice Sprite from Tilesheet…', icon: <Grid />, onSelect: () => setTileOpen(true) },
            { label: 'AI Generate State Artwork… (G)', icon: <Sparkles />, onSelect: () => void st.generateFor(key, label) }
          ]
        : []),
      ...(st.supportsFraming && !readOnly
        ? [
            { label: 'Mirror Horizontally (H)', icon: <FlipHorizontal2 />, onSelect: st.toggleFlipX },
            { label: 'Flip Vertically (V)', icon: <FlipVertical2 />, onSelect: st.toggleFlipY }
          ]
        : []),
      ...(activeMediaId
        ? [
            {
              label: 'Copy State Media & Framing',
              icon: <Copy />,
              onSelect: () => {
                copiedStatePatch = { picture: activeMediaId, framing: { ...effectiveFraming } }
                toast.info('State copied', `Copied "${label}" media & framing.`)
              }
            }
          ]
        : []),
      ...(copiedStatePatch && !readOnly
        ? [
            {
              label: `Paste Media & Framing onto "${label}"`,
              icon: <ClipboardPaste />,
              onSelect: () => {
                if (!copiedStatePatch) return
                st.updateStateValues(key, {
                  ...(copiedStatePatch.picture ? { picture: copiedStatePatch.picture } : {}),
                  ...copiedStatePatch.framing
                })
              }
            }
          ]
        : []),
      ...(!isBase && activePose && !readOnly
        ? [{ label: `Clear "${label}" Override`, icon: <Trash2 />, danger: true, onSelect: () => st.clearStateOverride(key) }]
        : []),
      { label: backdrop ? 'Change Test Backdrop…' : 'Set Test Stage Backdrop…', icon: <ImagePlus />, onSelect: pickBackdrop },
      ...(hasCrop && !readOnly ? [{ label: 'Reset State Crop Framing', icon: <RotateCcw />, onSelect: st.resetFraming }] : []),
      { label: 'Reset Stage Camera (0)', icon: <RotateCcw />, onSelect: resetCamera }
    ])
  }

  const effects = useMemo<VisualEffectInstance[]>(() => (vfxId ? [{ id: `vfx:${vfxId}`, intensity: 0.9 }] : EMPTY_EFFECTS), [vfxId])
  const slotAlign = slot === 'left' ? 'justify-start pl-[14%]' : slot === 'right' ? 'justify-end pr-[14%]' : 'justify-center'
  const camMoved = camZoom !== 1 || camPan.x !== 0 || camPan.y !== 0
  const camTransform = { transform: `translate3d(${camPan.x}px, ${camPan.y}px, 0) scale(${camZoom})`, transformOrigin: 'center center' }
  const stateNote = isBase
    ? hasCrop
      ? `${effectiveFraming.cropZoom.toFixed(2)}× · ${Math.round(effectiveFraming.focusX)}%, ${Math.round(effectiveFraming.focusY)}%`
      : 'Base'
    : activePose?.picture
      ? hasCrop
        ? `Custom · ${effectiveFraming.cropZoom.toFixed(2)}×`
        : 'Custom art'
      : hasCrop
        ? `Framed ${effectiveFraming.cropZoom.toFixed(2)}×`
        : activePose
          ? 'Look override'
          : 'Inherits base'

  return (
    <div
      ref={stageRef}
      {...fileDrop.props}
      onPointerDown={onPointerDown}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], button, input, textarea')) return
        resetCamera()
      }}
      onContextMenu={onContextMenu}
      className={cn(
        'relative flex min-h-0 flex-1 overflow-hidden bg-well select-none',
        dragging !== 'none' || spacePanning ? 'cursor-grabbing' : 'cursor-grab'
      )}
    >
      <DropOverlay show={fileDrop.over} label={`Drop media to assign to "${activeState.label}"`} className="z-[90]" />

      <StageBackdrop backdropImage={backdrop ?? undefined} darken="medium">
        <div className={cn('pointer-events-none absolute inset-0 z-[4] flex items-center pb-14', slotAlign)}>
          {hasVisual ? (
            <div
              ref={frameRef}
              className="group/frame pointer-events-auto relative h-[min(64vh,420px)] w-[min(64vh,420px)] overflow-visible"
              style={camTransform}
            >
              <LiveAvatar
                avatar={avatar}
                pose={preview.pose}
                target={avatarTarget}
                className="h-full w-full shadow-[0_14px_36px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]"
              />
              {st.supportsFraming && !readOnly && (
                <div
                  className={cn(
                    'pointer-events-none absolute inset-0 border border-accent/0 transition-opacity',
                    dragging === 'framing' ? 'border-accent/80 opacity-100' : 'opacity-0 group-hover/frame:opacity-100'
                  )}
                >
                  <span className="absolute left-1.5 top-1.5 h-3 w-3 border-l-2 border-t-2 border-accent/85" />
                  <span className="absolute right-1.5 top-1.5 h-3 w-3 border-r-2 border-t-2 border-accent/85" />
                  <span className="absolute bottom-1.5 left-1.5 h-3 w-3 border-b-2 border-l-2 border-accent/85" />
                  <span className="absolute bottom-1.5 right-1.5 h-3 w-3 border-b-2 border-r-2 border-accent/85" />
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-label text-[8.5px] caps-8 text-accent">
                    {dragging === 'framing'
                      ? `${effectiveFraming.cropZoom.toFixed(2)}× · ${Math.round(effectiveFraming.focusX)}%, ${Math.round(effectiveFraming.focusY)}%`
                      : 'Drag & scroll to frame live · Space to pan stage'}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div
              className="pointer-events-auto flex flex-col items-center gap-2 border border-dashed border-line/60 tone-panel-85 px-6 py-5 text-center"
              data-canvas-ui
            >
              <span className="font-display text-[13px] font-bold text-ink">No avatar media set</span>
              <span className="font-ui text-[11px] text-dim">
                Drop an image, GIF, SVG, or video here, right-click the stage, or switch renderer in the Inspector.
              </span>
              <div className="flex items-center gap-1.5">
                {st.supportsMedia && !readOnly && (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<ImagePlus />}
                    onClick={() => void st.pickMediaFor(activeState.key, activeState.label)}
                  >
                    Choose media…
                  </Button>
                )}
                {onToggleAgent && (
                  <Button size="sm" variant="secondary" icon={<Bot />} onClick={onToggleAgent}>
                    Ask Agent
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </StageBackdrop>

      {effects.length > 0 && (
        <VisualEffectsLayer
          effects={effects}
          lightingZ="z-[2]"
          atmosphereZ="z-[8]"
          impactZ="z-[18]"
          targetRef={stageRef}
          triggerKey={`${activeState.key}:${vfxTick}`}
          listenBus={false}
        />
      )}

      {/* Floating Always-Live Status & Direct Framing Bar */}
      <div
        data-canvas-ui
        data-slate-avoid="top"
        className="pointer-events-none absolute inset-x-3 top-2.5 z-20 flex flex-wrap items-center justify-between gap-2 font-ui text-[10.5px]"
      >
        <div className="pointer-events-auto flex items-center gap-1.5">{headerLeft}</div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 border border-line/55 tone-panel-90 px-2.5 py-1 shadow-panel">
          <span className="font-display font-bold capitalize text-accent">{activeState.label}</span>
          <span className="font-data text-[9.5px] text-dim">{stateNote}</span>

          {st.supportsFraming && !readOnly && (
            <>
              <div className="mx-0.5 h-3.5 w-px bg-line/45" />
              <Button size="sm" variant="ghost" onClick={() => st.applyPreset('full')}>
                Full
              </Button>
              <Button size="sm" variant="ghost" onClick={() => st.applyPreset('upper')}>
                Upper
              </Button>
              <Button size="sm" variant="ghost" onClick={() => st.applyPreset('head')}>
                Head
              </Button>
              <Button
                size="sm"
                variant="ghost"
                active={effectiveFraming.flipX}
                icon={<FlipHorizontal2 />}
                title="Mirror X (H)"
                onClick={st.toggleFlipX}
              />
              <Button
                size="sm"
                variant="ghost"
                active={effectiveFraming.flipY}
                icon={<FlipVertical2 />}
                title="Flip Y (V)"
                onClick={st.toggleFlipY}
              />
              {hasCrop && (
                <Button size="sm" variant="ghost" icon={<RotateCcw />} title="Reset crop framing" onClick={st.resetFraming}>
                  Reset crop
                </Button>
              )}
            </>
          )}

          {camMoved && (
            <Button size="sm" variant="ghost" icon={<RotateCcw />} title="Reset stage camera (0 or double-click)" onClick={resetCamera}>
              Stage {Math.round(camZoom * 100)}%
            </Button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">{headerRight}</div>
      </div>

      {slates.showDialogue && (
        <div data-canvas-ui className="pointer-events-auto absolute bottom-5 left-1/2 z-20 w-[min(640px,82%)] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 border border-b-0 border-t-2 border-line/60 border-t-accent tone-panel-95 px-3.5 py-1 shadow-lg">
            <span className="font-display text-[13.5px] font-bold text-accent">{title}</span>
            <span className="font-label text-[9px] caps-10 capitalize text-dim">[{activeState.label}]</span>
          </div>
          <div className="shell-slate border border-line/60 px-3 py-2 shadow-2xl">
            <Input
              value={sampleLine}
              onChange={(e) => setSampleLine(e.target.value)}
              placeholder={`Sample line for "${activeState.label}" — ←/→ cycles states · right-click for actions…`}
              className="w-full border-transparent bg-transparent font-serif text-[14.5px]"
            />
          </div>
        </div>
      )}

      <div data-canvas-ui className="contents">
        <GraphSlateStackProvider>
          <GraphCanvasSlate
            open={slates.statesOpen}
            storageKey={`${storagePrefix}.states.v3`}
            defaultDock="left"
            title={`States (${st.configuredCount}/${st.stateList.length - 1})`}
            shortTitle="States"
            tag="STATES"
            defaultWidth={364}
            defaultHeight={560}
            minWidth={250}
            anchor="left"
            zIndex={35}
            onClose={() => slates.setStatesOpen(false)}
          >
            <UnifiedStateCards st={st} onSelect={select} />
          </GraphCanvasSlate>

          <GraphCanvasSlate
            open={slates.inspectorOpen}
            storageKey={`${storagePrefix}.inspector.v3`}
            defaultDock="right"
            title={activeState.label}
            shortTitle="Look & FX"
            tag={isBase ? 'BASE' : 'STATE'}
            defaultWidth={360}
            defaultHeight={560}
            minWidth={280}
            anchor="right"
            zIndex={36}
            actions={<InspectorToggles view={view} onView={setView} treatments={avatar.treatments?.length ?? 0} />}
            onClose={() => slates.setInspectorOpen(false)}
          >
            <UnifiedStateInspector
              view={view}
              st={st}
              onTilesheet={() => setTileOpen(true)}
              onSelectState={select}
              extraMediaActions={extraMediaActions}
              stage={{
                preview,
                slot,
                setSlot,
                backdrop,
                setBackdrop,
                vfxId,
                setVfxId: (id) => {
                  setVfxId(id)
                  setVfxTick((t) => t + 1)
                },
                replayVfx: () => setVfxTick((t) => t + 1)
              }}
            />
          </GraphCanvasSlate>
        </GraphSlateStackProvider>
      </div>

      <TilePicker
        open={tileOpen}
        onClose={() => setTileOpen(false)}
        onPick={(res) => res.assetId && st.assignAsset(activeState.key, res.assetId)}
      />
    </div>
  )
}
