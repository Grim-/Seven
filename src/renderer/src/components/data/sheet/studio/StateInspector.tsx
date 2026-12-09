import type { ReactNode } from 'react'
import { Activity, Camera, Crop, FlipHorizontal2, FlipVertical2, Grid, ImagePlus, Images, Sparkles, Trash2, Wand2, X, Zap } from 'lucide-react'
import { ACTIVITIES, MOODS, REACTION_POSES, type Activity as AvatarActivity } from '@shared/moods'
import type { CharacterPortraitCrop } from '@shared/types'
import { cn } from '../../../../lib/cn'
import { MoodPad } from '../../../avatars/studio/MoodPad'
import { TreatmentStackEditor } from '../../../avatars/studio/treatments/TreatmentStackEditor'
import type { useStagePreview } from '../../../avatars/studio/useStagePreview'
import { SettingControls } from '../../../settingSpec/SettingControls'
import { Button, Segmented } from '../../../ui'
import { vfxPresets } from '../../../vfx'
import { VfxPicker } from '../../../vfx/VfxPicker'
import { pickPicture } from '../../PicturePicker'
import { BASE_STATE, type StudioState } from './useStudioState'

export type InspectorView = 'media' | 'motion' | 'signal' | 'stage'
export type StageSlot = 'left' | 'center' | 'right'

const VIEWS: readonly { value: InspectorView; label: string; icon: ReactNode }[] = [
  { value: 'media', label: 'Media & Crop', icon: <Crop /> },
  { value: 'motion', label: 'Motion & Look', icon: <Activity /> },
  { value: 'signal', label: 'Treatments', icon: <Wand2 /> },
  { value: 'stage', label: 'Stage Test', icon: <Zap /> }
]

const ACTIVITY_OPTIONS = ACTIVITIES.map((a) => ({ value: a.name as AvatarActivity, label: a.label }))

const CROP_PRESETS: readonly { label: string; crop: CharacterPortraitCrop | null }[] = [
  { label: 'Full', crop: null },
  { label: 'Upper Body', crop: { focusX: 50, focusY: 32, zoom: 1.65 } },
  { label: 'Head', crop: { focusX: 50, focusY: 18, zoom: 2.5 } }
]

export interface StageTestControls {
  preview: ReturnType<typeof useStagePreview>
  slot: StageSlot
  setSlot: (slot: StageSlot) => void
  backdrop: string | null
  setBackdrop: (id: string | null) => void
  vfxId: string
  setVfxId: (id: string) => void
  replayVfx: () => void
}

export function InspectorToggles({ view, onView, treatments }: { view: InspectorView; onView: (v: InspectorView) => void; treatments: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {VIEWS.map((v) => (
        <Button
          key={v.value}
          size="sm"
          variant="ghost"
          active={view === v.value}
          icon={v.icon}
          title={v.value === 'signal' && treatments ? `${v.label} (${treatments})` : v.label}
          onClick={() => onView(v.value)}
        />
      ))}
    </div>
  )
}

function Section({ label, aside, children, first = false }: { label: string; aside?: ReactNode; children: ReactNode; first?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-1.5', !first && 'border-t border-line/35 pt-2.5')}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[9px] caps-8 text-dim">{label}</span>
        {aside}
      </div>
      {children}
    </div>
  )
}

export function StateInspector({
  view,
  st,
  onTilesheet,
  onFrameWithCamera,
  onApplyCameraCrop,
  onSelectState,
  stage
}: {
  view: InspectorView
  st: StudioState
  onTilesheet: () => void
  onFrameWithCamera: () => void
  onApplyCameraCrop: () => void
  onSelectState: (key: string) => void
  stage: StageTestControls
}) {
  const { activeState, activeEntry, isBase, effectiveCrop, sheet, expressions } = st
  const key = activeState.key
  const label = activeState.label
  const title = VIEWS.find((v) => v.value === view)?.label ?? ''

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
      <div className="shrink-0 border-b border-line/35 px-3 py-1.5 font-label text-[9.5px] caps-10 text-accent">{title}</div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {view === 'media' && (
          <>
            <Section first label={isBase ? 'Base portrait' : `State media — ${label}`}>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="primary" icon={<Images />} onClick={() => void st.pickMediaFor(key, label)}>
                  Vault
                </Button>
                <Button size="sm" variant="ghost" icon={<ImagePlus />} onClick={() => void st.importDiskFor(key, label)}>
                  Disk
                </Button>
                <Button size="sm" variant="ghost" icon={<Sparkles />} onClick={() => void st.generateFor(key, label)}>
                  Generate
                </Button>
                <Button size="sm" variant="ghost" icon={<Grid />} onClick={onTilesheet}>
                  Tilesheet
                </Button>
              </div>
              {!isBase && (activeEntry?.assetId || activeEntry?.crop || activeEntry?.flipX || activeEntry?.flipY) && (
                <Button size="sm" variant="ghost" icon={<Trash2 />} className="self-start" onClick={() => st.setEntry(key, null)}>
                  Clear override (use base)
                </Button>
              )}
            </Section>
            <Section
              label="Crop framing"
              aside={
                effectiveCrop && (
                  <span className="font-data text-[9.5px] text-tint-cyan">
                    {effectiveCrop.zoom.toFixed(2)}× · {Math.round(effectiveCrop.focusX)}%, {Math.round(effectiveCrop.focusY)}%
                  </span>
                )
              }
            >
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" icon={<Crop />} onClick={onFrameWithCamera}>
                  Frame
                </Button>
                <Button size="sm" variant="secondary" icon={<Camera />} onClick={onApplyCameraCrop}>
                  Apply crop
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                {CROP_PRESETS.map((preset) => (
                  <Button key={preset.label} size="sm" variant="ghost" onClick={() => st.applyCrop(preset.crop)}>
                    {preset.label}
                  </Button>
                ))}
              </div>
            </Section>
            <Section label="Orientation (H / V)">
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" active={st.effectiveFlipX} icon={<FlipHorizontal2 />} onClick={st.toggleFlipX}>
                  Mirror X
                </Button>
                <Button size="sm" variant="ghost" active={st.effectiveFlipY} icon={<FlipVertical2 />} onClick={st.toggleFlipY}>
                  Flip Y
                </Button>
              </div>
            </Section>
          </>
        )}

        {view === 'motion' && (
          <div className="flex flex-col gap-2">
            <span className="text-[10.5px] text-dim">
              {isBase ? 'Base motion, pointer lean, mood colour and scan line.' : `Overrides for "${label}"; unset controls use the base.`}
            </span>
            <div className="grid grid-cols-1 gap-2.5">
              <SettingControls
                specs={st.activeLookSpecs}
                values={st.activeLookValues}
                onChange={st.changeLookSetting}
                changed={st.changedPoseKeys}
                onReset={isBase ? undefined : st.resetLookSetting}
              />
            </div>
          </div>
        )}

        {view === 'signal' && (
          <TreatmentStackEditor avatar={st.previewAvatar} entries={sheet.avatarLook?.treatments ?? []} onChange={st.setTreatments} editing={st.editingPoseKey} readOnly={false} />
        )}

        {view === 'stage' && (
          <>
            <Section first label="Activity">
              <Segmented value={stage.preview.activity} options={ACTIVITY_OPTIONS} onChange={stage.preview.setActivity} wrap />
            </Section>
            <Section label="Mood pad (energy × warmth)">
              <MoodPad
                value={stage.preview.dials}
                marks={MOODS.map((m) => ({ name: m.name, label: m.label, energy: m.energy, warmth: m.warmth, marked: Boolean(expressions[m.name] || sheet.avatarLook?.poses?.[m.name]) }))}
                active={st.editingPoseKey}
                onChange={stage.preview.setDials}
                onPick={(k) => onSelectState(k || BASE_STATE)}
                className="w-full"
              />
            </Section>
            <Section label="Reactions & cues">
              <div className="flex flex-wrap gap-1">
                {REACTION_POSES.map((r) => (
                  <Button key={r.name} size="sm" variant="badge" onClick={() => stage.preview.react(r.name)}>
                    {r.label}
                  </Button>
                ))}
                {vfxPresets().map((p) => (
                  <Button key={p.id} size="sm" variant="ghost" onClick={() => stage.preview.effect(p.id)}>
                    {p.label}
                  </Button>
                ))}
              </div>
            </Section>
            <Section label="Stage slot">
              <Segmented
                value={stage.slot}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'center', label: 'Center' },
                  { value: 'right', label: 'Right' }
                ]}
                onChange={(v) => stage.setSlot(v as StageSlot)}
              />
            </Section>
            <Section label="Test backdrop">
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ImagePlus />}
                  onClick={() => void pickPicture(stage.backdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then((r) => r && stage.setBackdrop(r.id))}
                >
                  {stage.backdrop ? 'Change' : 'Pick'}
                </Button>
                {stage.backdrop && <Button size="sm" variant="ghost" icon={<X />} title="Remove backdrop" onClick={() => stage.setBackdrop(null)} />}
              </div>
            </Section>
            <Section label="Test VFX overlay">
              <VfxPicker value={stage.vfxId} placeholder="None" onChange={(id) => stage.setVfxId(id ?? '')} />
              {stage.vfxId && (
                <Button size="sm" variant="ghost" icon={<Sparkles />} className="self-start" onClick={stage.replayVfx}>
                  Replay
                </Button>
              )}
            </Section>
          </>
        )}
      </div>
    </div>
  )
}
