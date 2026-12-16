import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { Eye, EyeOff, ImagePlus, SquareDashedBottom, Trash2 } from 'lucide-react'
import {
  cleanStageSet,
  isStageSetEmpty,
  readPlaceStage,
  serializePlaceStage,
  type StageSet
} from '@shared/stageSet'
import type { StageProp } from '@shared/game/storyboards'
import type { WorldEntity } from '@shared/world'
import { CameraDirectorPanel } from '../backdrop/CameraDirectorPanel'
import { VisualEffectsLayer, triggerStageEffect } from '../backdrop/VisualEffectsLayer'
import { VisualEffectsPicker } from '../backdrop/VisualEffectsPicker'
import { AudioCuePanel } from '../shell/AudioCuePanel'
import { StageBackdrop, openArtMenu } from '../play/stageVisuals'
import { StagePropsLayer } from '../play/storyboard/StagePropsLayer'
import { StagePropsEditorPanel } from './inspector/StagePropsEditorPanel'
import { Button, Gutter, MainPane, Segmented, SidePane, Slider, Split } from '../ui'

type StageTab = 'backdrop' | 'effects' | 'audio' | 'props'

const STAGE_TABS: { value: StageTab; label: string }[] = [
  { value: 'backdrop', label: 'Backdrop & Camera' },
  { value: 'effects', label: 'Visual FX' },
  { value: 'audio', label: 'Audio' },
  { value: 'props', label: 'Props & Zones' }
]

/**
 * Live-stage editing bridge so a floating Place Stage Slate can edit Click Zones & Props
 * directly on the full-size Chat viewport behind it (even with the mini-preview hidden).
 */
export interface LiveStageEditSession {
  worldId: string
  placeKey: string
  selectedPropId: string | null
  onSelectProp: (id: string | null) => void
  onMoveResizeProp: (id: string, patch: Partial<StageProp>) => void
}

export const useLiveStageEdit = create<{
  active: LiveStageEditSession | null
  setActive: (next: LiveStageEditSession | null) => void
}>((set) => ({
  active: null,
  setActive: (active) => set({ active })
}))

/**
 * Unified Place Stage Editor (World Place Editor & Floating Stage Slate).
 * - Uses Seven's resizable `Split` + `Gutter` when the preview is shown.
 * - Toggleable `Preview` (defaults OFF when floating over Chat so the real Chat behind it stays visible!).
 * - When editing Props & Zones in floating mode, `Edit on Live Stage` lets you drag & reshape Click Zones
 *   directly on the full-size Chat backdrop.
 */
export function PlaceStageEditor({
  worldId,
  placeKey,
  placeName,
  place,
  onSaveStage,
  floating = false,
  defaultPreview
}: {
  worldId?: string
  placeKey?: string
  placeName: string
  place: WorldEntity
  onSaveStage: (serialized: string) => void
  floating?: boolean
  defaultPreview?: boolean
}) {
  const persistedStage: StageSet = readPlaceStage(place) ?? {}
  const [stage, setStage] = useState<StageSet>(persistedStage)
  const stageRef = useRef(stage)
  stageRef.current = stage
  const saveTimerRef = useRef<number | null>(null)
  const latestSaveRef = useRef(onSaveStage)
  latestSaveRef.current = onSaveStage

  // Sync local optimistic stage when switching Places or external updates arrive while idle
  const serializedPersisted = typeof place.Stage === 'string' ? place.Stage : ''
  useEffect(() => {
    if (saveTimerRef.current !== null) return
    setStage(readPlaceStage(place) ?? {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, placeKey, serializedPersisted])

  useEffect(
    () => () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
        latestSaveRef.current(serializePlaceStage(stageRef.current))
      }
    },
    []
  )

  const [tab, setTab] = useState<StageTab>('backdrop')
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState<boolean>(() => defaultPreview ?? !floating)
  const [liveEditOn, setLiveEditOn] = useState<boolean>(() => floating)
  const [inspectorWidth, setInspectorWidth] = useState(380)

  useEffect(() => {
    if (defaultPreview !== undefined) setShowPreview(defaultPreview)
  }, [defaultPreview])

  const update = (patch: Partial<StageSet>, immediate = false) => {
    const next = cleanStageSet({ ...stageRef.current, ...patch }) ?? {}
    stageRef.current = next
    setStage(next)
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    if (immediate) {
      latestSaveRef.current(serializePlaceStage(next))
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null
        latestSaveRef.current(serializePlaceStage(stageRef.current))
      }, 160)
    }
  }

  const updateProps = (props: StageProp[]) => update({ props })

  const moveResizeProp = (id: string, patch: Partial<StageProp>) => {
    const cur = stageRef.current.props ?? []
    update({ props: cur.map((p) => (p.id === id ? { ...p, ...patch } : p)) }, true)
  }

  // Publish live-stage edit handles directly onto the Chat viewport behind the floating slate
  useEffect(() => {
    if (!floating || !worldId || !placeKey || !liveEditOn || tab !== 'props') {
      const cur = useLiveStageEdit.getState().active
      if (cur && cur.worldId === worldId && cur.placeKey === placeKey) {
        useLiveStageEdit.getState().setActive(null)
      }
      return
    }
    useLiveStageEdit.getState().setActive({
      worldId,
      placeKey,
      selectedPropId,
      onSelectProp: setSelectedPropId,
      onMoveResizeProp: moveResizeProp
    })
    return () => {
      const cur = useLiveStageEdit.getState().active
      if (cur && cur.worldId === worldId && cur.placeKey === placeKey) {
        useLiveStageEdit.getState().setActive(null)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floating, worldId, placeKey, liveEditOn, tab, selectedPropId, stage.props])

  const hasStage = !isStageSetEmpty(stage)
  const fxCount = stage.effects?.length ?? 0
  const propCount = stage.props?.length ?? 0
  const dim = stage.dim ?? 0.35
  const blur = stage.blur ?? 0

  const controlsPane = (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2.5 overflow-hidden border border-line/50 tone-surface-60 p-2.5">
      {/* Compact top toolbar: Tabs + Backdrop Pick + Preview Toggle */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-line/35 pb-2">
        <Segmented value={tab} options={STAGE_TABS} onChange={setTab} wrap />
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            icon={<ImagePlus className="h-3.5 w-3.5" />}
            onClick={(e) =>
              openArtMenu(e, {
                title: `${placeName} backdrop`,
                prompt: `${placeName} — ${String(place.Looks ?? '').slice(0, 140)}`,
                currentImage: stage.backdrop ?? null,
                onPicked: (assetId) => update({ backdrop: assetId || undefined })
              })
            }
          >
            {stage.backdrop ? 'Backdrop' : 'Pick Backdrop'}
          </Button>
          {floating && tab === 'props' && (
            <Button
              size="sm"
              variant={liveEditOn ? 'primary' : 'ghost'}
              icon={<SquareDashedBottom className="h-3.5 w-3.5" />}
              onClick={() => setLiveEditOn((v) => !v)}
              title="Drag and resize Click Zones & Props directly on the live Chat window behind this slate"
            >
              {liveEditOn ? 'Editing Live' : 'Edit Live'}
            </Button>
          )}
          <Button
            size="sm"
            variant={showPreview ? 'secondary' : 'ghost'}
            icon={showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            onClick={() => setShowPreview((v) => !v)}
            title={showPreview ? 'Hide mini preview (see the live window behind)' : 'Show mini stage preview'}
          >
            Preview
          </Button>
          {hasStage && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 className="h-3 w-3" />}
              onClick={() => {
                if (saveTimerRef.current !== null) {
                  window.clearTimeout(saveTimerRef.current)
                  saveTimerRef.current = null
                }
                stageRef.current = {}
                setStage({})
                onSaveStage('')
              }}
              title="Clear entire Place Stage"
            />
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === 'backdrop' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 border border-line/45 tone-well-60 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[10px] font-bold caps-8 text-accent-soft">Backdrop Tone</span>
                <span className="font-ui text-[10px] text-dim">
                  {[
                    stage.backdrop ? 'Backdrop' : null,
                    fxCount ? `${fxCount} FX` : null,
                    stage.audio ? 'Audio' : null,
                    propCount ? `${propCount} Props` : null
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No stage art yet'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex items-center gap-2 font-ui text-[11px] text-dim">
                  <span className="w-12 shrink-0">Darken</span>
                  <div className="min-w-0 flex-1">
                    <Slider value={Math.round(dim * 100)} onChange={(v) => update({ dim: v / 100 })} min={0} max={90} />
                  </div>
                  <span className="w-8 text-right font-data text-[10.5px] text-ink">{Math.round(dim * 100)}%</span>
                </label>
                <label className="flex items-center gap-2 font-ui text-[11px] text-dim">
                  <span className="w-10 shrink-0">Blur</span>
                  <div className="min-w-0 flex-1">
                    <Slider value={blur} onChange={(v) => update({ blur: v })} min={0} max={20} />
                  </div>
                  <span className="w-8 text-right font-data text-[10.5px] text-ink">{blur}px</span>
                </label>
              </div>
            </div>

            <CameraDirectorPanel
              value={stage.camera}
              backdropImage={stage.backdrop}
              onChange={(camera) => update({ camera })}
              compact
            />
          </div>
        )}

        {tab === 'effects' && (
          <VisualEffectsPicker
            effects={stage.effects ?? []}
            onChange={(effects) => update({ effects })}
            onPreviewImpact={(ef) => triggerStageEffect(ef)}
            compact
          />
        )}

        {tab === 'audio' && (
          <AudioCuePanel value={stage.audio} onChange={(audio) => update({ audio })} />
        )}

        {tab === 'props' && (
          <div className="flex flex-col gap-2">
            {floating && liveEditOn && (
              <div className="border border-accent/45 bg-accent/10 px-2.5 py-1.5 font-ui text-[11px] text-ink">
                Click <strong className="text-accent">+ Click Zone</strong> below, then drag the dashed box &amp; corner handles directly on the Chat backdrop behind this slate.
              </div>
            )}
            <StagePropsEditorPanel
              titleContext={placeName}
              props={stage.props ?? []}
              showTextLayout={false}
              selectedPropId={selectedPropId}
              onSelectProp={setSelectedPropId}
              onChangeProps={updateProps}
            />
          </div>
        )}
      </div>
    </div>
  )

  if (!showPreview) {
    return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{controlsPane}</div>
  }

  return (
    <Split className="min-h-0 flex-1">
      <MainPane id="place-stage-preview" className="pr-2">
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
          <div className="relative aspect-video w-full overflow-hidden border border-line/60 bg-bg">
            <div
              className="absolute inset-0"
              style={blur > 0 ? { filter: `blur(${blur}px)`, transform: 'scale(1.04)' } : undefined}
            >
              <StageBackdrop
                backdropImage={stage.backdrop ?? null}
                camera={stage.camera ?? null}
                darken="light"
              >
                <StagePropsLayer
                  props={stage.props}
                  zBand="behind_cast"
                  editorMode
                  selectedPropId={selectedPropId}
                  onSelectProp={(id) => {
                    setSelectedPropId(id)
                    setTab('props')
                  }}
                  onMoveResizeProp={moveResizeProp}
                />
                <StagePropsLayer
                  props={stage.props}
                  zBand="over_cast"
                  editorMode
                  selectedPropId={selectedPropId}
                  onSelectProp={(id) => {
                    setSelectedPropId(id)
                    setTab('props')
                  }}
                  onMoveResizeProp={moveResizeProp}
                />
                <StagePropsLayer
                  props={stage.props}
                  zBand="over_ui"
                  editorMode
                  selectedPropId={selectedPropId}
                  onSelectProp={(id) => {
                    setSelectedPropId(id)
                    setTab('props')
                  }}
                  onMoveResizeProp={moveResizeProp}
                />
              </StageBackdrop>
            </div>
            {dim > 0 && <div className="pointer-events-none absolute inset-0 bg-scrim" style={{ opacity: dim }} />}
            <VisualEffectsLayer effects={stage.effects ?? []} />
          </div>
          <div className="flex items-center justify-between font-ui text-[10.5px] text-dim">
            <span>Drag props &amp; click zone handles directly on the preview</span>
            <span>Drag the divider to resize panes</span>
          </div>
        </div>
      </MainPane>

      <Gutter />

      <SidePane
        id="place-stage-controls"
        width={inspectorWidth}
        min={300}
        max={620}
        reset={380}
        onWidth={setInspectorWidth}
      >
        {controlsPane}
      </SidePane>
    </Split>
  )
}
