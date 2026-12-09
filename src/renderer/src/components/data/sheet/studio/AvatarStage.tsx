import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Bot, Camera, ClipboardPaste, Copy, Crop, FlipHorizontal2, FlipVertical2, Grid, ImagePlus, Images, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import type { CharacterExpressionMedia } from '@shared/types'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { cn } from '../../../../lib/cn'
import { isEditableKeyboardTarget } from '../../../../lib/commandHistory'
import { addPaths, onlyKinds } from '../../../../lib/importFiles'
import { useFileDrop } from '../../../../lib/useFileDrop'
import { toast } from '../../../../store/toasts'
import { LiveAvatar } from '../../../avatars/LiveAvatar'
import { useStagePreview } from '../../../avatars/studio/useStagePreview'
import { VisualEffectsLayer } from '../../../backdrop/VisualEffectsLayer'
import { TilePicker } from '../../../game/TilePicker'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../../../nodeGraph'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { StageBackdrop } from '../../../play/stageVisuals'
import { Button, DropOverlay, Input, openMenu, Segmented } from '../../../ui'
import { pickPicture } from '../../PicturePicker'
import { portraitCropInnerStyle, portraitCropToStageCamera, stageCameraToPortraitCrop } from '../sheetAvatar'
import { StateCards } from './StateCards'
import { InspectorToggles, StateInspector, type InspectorView, type StageSlot } from './StateInspector'
import type { StageUi } from './StageToggles'
import { BASE_STATE, type StudioState } from './useStudioState'

type StageMode = 'live_avatar' | 'crop_stage'

const EMPTY_EFFECTS: VisualEffectInstance[] = []

let copiedStateMedia: CharacterExpressionMedia | null = null

export function AvatarStage({ st, onSelect, ui, onToggleAgent }: { st: StudioState; onSelect: (key: string) => void; ui: StageUi; onToggleAgent: () => void }) {
  const { sheet, title, activeState, activeEntry, isBase, activeMediaId, effectiveFlipX, effectiveFlipY, effectiveCrop } = st
  const avatarTarget = `char-studio-avatar:${sheet.id}`
  const preview = useStagePreview(avatarTarget, st.editingPoseKey)
  const [view, setView] = useState<InspectorView>('media')
  const [tileOpen, setTileOpen] = useState(false)
  const [mode, setMode] = useState<StageMode>('live_avatar')
  const [slot, setSlot] = useState<StageSlot>('center')
  const [sampleLine, setSampleLine] = useState('')
  const [backdrop, setBackdrop] = useState<string | null>(null)
  const [vfxId, setVfxId] = useState('')
  const [vfxTick, setVfxTick] = useState(0)
  const [camZoom, setCamZoom] = useState(1)
  const [camPan, setCamPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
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

  const frameBox = (fallbackW: number, fallbackH: number) => {
    const box = frameRef.current?.getBoundingClientRect()
    return { w: box?.width || fallbackW, h: box?.height || fallbackH }
  }

  const applyCameraAsCrop = () => {
    const { w, h } = frameBox(320, 380)
    const crop = stageCameraToPortraitCrop(camPan.x, camPan.y, camZoom, w, h)
    st.applyCrop(crop)
    resetCamera()
    toast.success('Crop applied', `Framed "${activeState.label}" at ${crop.zoom.toFixed(2)}× (${Math.round(crop.focusX)}%, ${Math.round(crop.focusY)}%).`)
  }

  const loadCropIntoCamera = () => {
    setMode('crop_stage')
    const { w, h } = frameBox(320, 380)
    const { panX, panY, zoom } = portraitCropToStageCamera(effectiveCrop, w, h)
    setCamZoom(zoom)
    setCamPan({ x: Math.round(panX), y: Math.round(panY) })
  }

  const changeMode = (next: StageMode) => {
    setMode(next)
    if (next === 'crop_stage' && effectiveCrop && camZoom === 1 && camPan.x === 0 && camPan.y === 0) {
      const { w, h } = frameBox(368, 460)
      const { panX, panY, zoom } = portraitCropToStageCamera(effectiveCrop, w, h)
      setCamZoom(zoom)
      setCamPan({ x: Math.round(panX), y: Math.round(panY) })
    } else if (next === 'live_avatar') resetCamera()
  }

  const fileDrop = useFileDrop((paths) => {
    if (!paths.length) return
    void addPaths(paths.slice(0, 1)).then((added) => {
      const fit = onlyKinds(added, ['image', 'video'], 'a character portrait/state')
      if (!fit[0]?.id) return
      st.assignAsset(activeState.key, fit[0].id)
      toast.success('State media updated', `Assigned "${fit[0].name}" to ${activeState.label}.`)
    })
  })

  const latest = useRef({ st, select, ui, onToggleAgent, resetCamera })
  latest.current = { st, select, ui, onToggleAgent, resetCamera }
  const [spacePanning, setSpacePanning] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editing = isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)
      if (e.code === 'Space' && !editing) {
        if (!e.repeat) setSpacePanning(true)
        return
      }
      if (editing || e.ctrlKey || e.metaKey || e.altKey) return
      const { st: s, select: pick, ui: u, onToggleAgent: agent, resetCamera: reset } = latest.current
      const list = s.stateList
      const idx = list.findIndex((x) => x.key === s.activeState.key)
      const k = e.key.toLowerCase()
      const actions: Record<string, () => void> = {
        arrowleft: () => pick(list[(idx - 1 + list.length) % list.length].key),
        '[': () => pick(list[(idx - 1 + list.length) % list.length].key),
        arrowright: () => pick(list[(idx + 1) % list.length].key),
        ']': () => pick(list[(idx + 1) % list.length].key),
        h: s.toggleFlipX,
        v: s.toggleFlipY,
        '0': reset,
        r: reset,
        '+': () => setCamZoom((z) => Math.min(3, Math.round((z + 0.15) * 100) / 100)),
        '=': () => setCamZoom((z) => Math.min(3, Math.round((z + 0.15) * 100) / 100)),
        '-': () => setCamZoom((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100)),
        d: () => u.setShowDialogue(!u.showDialogue),
        g: () => void s.generateFor(s.activeState.key, s.activeState.label),
        '1': () => u.setStatesOpen(!u.statesOpen),
        '2': () => u.setMediaOpen(!u.mediaOpen),
        '4': agent
      }
      const act = actions[k]
      if (!act) return
      e.preventDefault()
      act()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePanning(false)
    }
    const onBlur = () => setSpacePanning(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const onWheel = (e: WheelEvent) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    e.preventDefault()
    const rect = stageRef.current?.getBoundingClientRect()
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    setCamZoom((prevZoom) => {
      const nextZoom = Math.max(0.5, Math.min(6, Math.round(prevZoom * factor * 100) / 100))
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

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], button, input, textarea')) return
    if (e.button !== 0 && e.button !== 1) return
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const ox = camPan.x
    const oy = camPan.y
    setDragging(true)
    const onMove = (ev: PointerEvent) => setCamPan({ x: Math.round(ox + (ev.clientX - sx)), y: Math.round(oy + (ev.clientY - sy)) })
    const onUp = () => {
      setDragging(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const pickBackdrop = () => void pickPicture(backdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then((r) => r && setBackdrop(r.id))

  const onContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement | null)?.closest('[data-canvas-ui], input, textarea')) return
    const key = activeState.key
    const label = activeState.label
    openMenu(e, `${title} · ${label}`, [
      { label: 'Pick Vault Media (Img / GIF / SVG / Video)…', icon: <Images />, onSelect: () => void st.pickMediaFor(key, label) },
      { label: 'Import Media from Disk…', icon: <ImagePlus />, onSelect: () => void st.importDiskFor(key, label) },
      { label: 'Slice Sprite from Tilesheet…', icon: <Grid />, onSelect: () => setTileOpen(true) },
      { label: 'AI Generate State Artwork… (G)', icon: <Sparkles />, onSelect: () => void st.generateFor(key, label) },
      { label: 'Mirror Horizontally (H)', icon: <FlipHorizontal2 />, onSelect: st.toggleFlipX },
      { label: 'Flip Vertically (V)', icon: <FlipVertical2 />, onSelect: st.toggleFlipY },
      ...(activeMediaId
        ? [
            {
              label: 'Copy State Media',
              icon: <Copy />,
              onSelect: () => {
                copiedStateMedia = { assetId: activeMediaId, ...(effectiveFlipX ? { flipX: true } : {}), ...(effectiveFlipY ? { flipY: true } : {}) }
                toast.info('State media copied', `Copied "${label}" artwork.`)
              }
            }
          ]
        : []),
      ...(copiedStateMedia
        ? [
            {
              label: `Paste Media onto "${label}"`,
              icon: <ClipboardPaste />,
              onSelect: () => copiedStateMedia && st.setEntry(key, { ...copiedStateMedia })
            }
          ]
        : []),
      ...(!isBase && activeEntry?.assetId ? [{ label: `Clear "${label}" Override`, icon: <Trash2 />, danger: true, onSelect: () => st.setEntry(key, null) }] : []),
      { label: backdrop ? 'Change Test Backdrop…' : 'Set Test Stage Backdrop…', icon: <ImagePlus />, onSelect: pickBackdrop },
      { label: 'Apply Current Camera as State Crop', icon: <Crop />, onSelect: applyCameraAsCrop },
      ...(effectiveCrop ? [{ label: 'Reset State Crop Framing', icon: <RotateCcw />, onSelect: () => st.applyCrop(null) }] : []),
      { label: 'Reset Stage Camera (0)', icon: <RotateCcw />, onSelect: resetCamera }
    ])
  }

  const effects = useMemo<VisualEffectInstance[]>(() => (vfxId ? [{ id: `vfx:${vfxId}`, intensity: 0.9 }] : EMPTY_EFFECTS), [vfxId])
  const slotAlign = slot === 'left' ? 'justify-start pl-[14%]' : slot === 'right' ? 'justify-end pr-[14%]' : 'justify-center'
  const camMoved = camZoom !== 1 || camPan.x !== 0 || camPan.y !== 0
  const camTransform = { transform: `translate3d(${camPan.x}px, ${camPan.y}px, 0) scale(${camZoom})`, transformOrigin: 'center center' }
  const stateNote = isBase
    ? effectiveCrop
      ? `Cropped ${effectiveCrop.zoom.toFixed(1)}×`
      : 'Base'
    : activeEntry?.assetId
      ? 'Custom art'
      : activeEntry?.crop
        ? `Cropped base ${activeEntry.crop.zoom.toFixed(1)}×`
        : 'Base'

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
      className={cn('relative flex min-h-0 flex-1 overflow-hidden bg-well select-none', dragging || spacePanning ? 'cursor-grabbing' : 'cursor-grab')}
    >
      <DropOverlay show={fileDrop.over} label={`Drop media to assign to "${activeState.label}"`} className="z-[90]" />

      <StageBackdrop backdropImage={backdrop ?? undefined} darken="medium">
        <div className={cn('pointer-events-none absolute inset-0 z-[4] flex items-center pb-14', slotAlign)}>
          {activeMediaId ? (
            mode === 'live_avatar' ? (
              <div ref={frameRef} className="relative h-[min(64vh,420px)] w-[min(64vh,420px)] overflow-visible" style={camTransform}>
                <LiveAvatar
                  avatar={st.previewAvatar}
                  pose={preview.pose}
                  target={avatarTarget}
                  className="h-full w-full shadow-[0_14px_36px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]"
                />
              </div>
            ) : (
              <div
                ref={frameRef}
                className="relative h-[min(70vh,460px)] w-[min(56vh,368px)] overflow-hidden border border-accent/65 bg-bg/25 shadow-[0_14px_36px_color-mix(in_srgb,var(--color-shade)_85%,transparent)]"
              >
                <div className="flex h-full w-full items-center justify-center" style={camTransform}>
                  <div className="h-full w-full" style={{ transform: `scale(${effectiveFlipX ? -1 : 1}, ${effectiveFlipY ? -1 : 1})` }}>
                    <div className="h-full w-full" style={camMoved ? undefined : portraitCropInnerStyle(effectiveCrop)}>
                      <AssetMedia id={activeMediaId} autoPlay className="h-full w-full object-cover" />
                    </div>
                  </div>
                </div>
                <span className="pointer-events-none absolute left-2 top-2 border border-accent/60 tone-panel-90 px-1.5 py-0.5 font-label text-[8.5px] caps-10 text-accent">
                  Crop frame · pan &amp; zoom to focus
                </span>
              </div>
            )
          ) : (
            <div className="pointer-events-auto flex flex-col items-center gap-2 border border-dashed border-line/60 tone-panel-85 px-6 py-5 text-center" data-canvas-ui>
              <span className="font-display text-[13px] font-bold text-ink">No portrait set</span>
              <span className="font-ui text-[11px] text-dim">Drop an image/GIF/SVG/video here, right-click the stage, or ask the Agent.</span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="primary" icon={<ImagePlus />} onClick={() => void st.pickMediaFor(activeState.key, activeState.label)}>
                  Choose media…
                </Button>
                <Button size="sm" variant="secondary" icon={<Bot />} onClick={onToggleAgent}>
                  Ask Agent
                </Button>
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

      <div data-canvas-ui data-slate-avoid="top" className="pointer-events-auto absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 border border-line/55 tone-panel-90 px-2.5 py-1 font-ui text-[10.5px] shadow-lg">
        <span className="font-display font-bold capitalize text-accent">{activeState.label}</span>
        <span className="font-data text-[9.5px] text-dim">{stateNote}</span>
        <div className="border-l border-line/45 pl-2">
          <Segmented
            value={mode}
            options={[
              { value: 'live_avatar', label: 'Live Avatar' },
              { value: 'crop_stage', label: 'Frame / Crop' }
            ]}
            onChange={(m) => changeMode(m as StageMode)}
          />
        </div>
        {camMoved && (
          <>
            <Button size="sm" variant="secondary" icon={<Camera />} title="Save the current camera as this state's crop" onClick={applyCameraAsCrop}>
              Apply as crop
            </Button>
            <Button size="sm" variant="ghost" icon={<RotateCcw />} title="Reset camera (0 or double-click)" onClick={resetCamera}>
              {Math.round(camZoom * 100)}%
            </Button>
          </>
        )}
      </div>

      {ui.showDialogue && (
        <div data-canvas-ui data-slate-avoid="bottom" className="pointer-events-auto absolute bottom-5 left-1/2 z-20 w-[min(640px,82%)] -translate-x-1/2">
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

      <GraphSlateStackProvider>
        <GraphCanvasSlate
          open={ui.statesOpen}
          storageKey="seven.charStudio.states.v2"
          defaultDock="left"
          title={`States (${st.configuredCount}/${st.stateList.length - 1})`}
          shortTitle="States"
          tag="STATES"
          defaultWidth={364}
          defaultHeight={560}
          minWidth={250}
          anchor="left"
          zIndex={35}
          onClose={() => ui.setStatesOpen(false)}
        >
          <StateCards st={st} onSelect={select} />
        </GraphCanvasSlate>

        <GraphCanvasSlate
          open={ui.mediaOpen}
          storageKey="seven.charStudio.media.v2"
          defaultDock="right"
          title={activeState.label}
          shortTitle="Look & FX"
          tag={isBase ? 'BASE' : 'STATE'}
          defaultWidth={360}
          defaultHeight={560}
          minWidth={280}
          anchor="right"
          zIndex={36}
          actions={<InspectorToggles view={view} onView={setView} treatments={sheet.avatarLook?.treatments?.length ?? 0} />}
          onClose={() => ui.setMediaOpen(false)}
        >
          <StateInspector
            view={view}
            st={st}
            onTilesheet={() => setTileOpen(true)}
            onFrameWithCamera={loadCropIntoCamera}
            onApplyCameraCrop={applyCameraAsCrop}
            onSelectState={select}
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

      <TilePicker open={tileOpen} onClose={() => setTileOpen(false)} onPick={(res) => res.assetId && st.assignAsset(activeState.key, res.assetId)} />
    </div>
  )
}
