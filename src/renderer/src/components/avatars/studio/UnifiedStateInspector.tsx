import type { ReactNode } from 'react'
import {
  Activity,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  ImagePlus,
  Images,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap
} from 'lucide-react'
import { avatarRenderers, type AvatarFraming } from '@shared/avatars'
import { ACTIVITIES, MOODS, REACTION_POSES, type Activity as AvatarActivity } from '@shared/moods'
import { cn } from '../../../lib/cn'
import { SettingControls } from '../../settingSpec/SettingControls'
import { Button, Segmented } from '../../ui'
import { vfxPresets } from '../../vfx'
import { VfxPicker } from '../../vfx/VfxPicker'
import { pickPicture } from '../../data/PicturePicker'
import { MoodPad } from './MoodPad'
import { TreatmentStackEditor } from './treatments/TreatmentStackEditor'
import type { useStagePreview } from './useStagePreview'
import { BASE_STATE, type UnifiedAvatarStudio } from './useUnifiedAvatarStudio'

export type InspectorView = 'media' | 'motion' | 'signal' | 'stage'
export type StageSlot = 'left' | 'center' | 'right'

const VIEWS: readonly { value: InspectorView; label: string; icon: ReactNode }[] = [
  { value: 'media', label: 'Renderer & Look', icon: <Crop /> },
  { value: 'motion', label: 'Motion & FX', icon: <Activity /> },
  { value: 'signal', label: 'Treatments', icon: <Wand2 /> },
  { value: 'stage', label: 'Stage Test', icon: <Zap /> }
]

const ACTIVITY_OPTIONS = ACTIVITIES.map((a) => ({ value: a.name as AvatarActivity, label: a.label }))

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

export function InspectorToggles({
  view,
  onView,
  treatments
}: {
  view: InspectorView
  onView: (v: InspectorView) => void
  treatments: number
}) {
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

function Section({
  label,
  aside,
  children,
  first = false
}: {
  label: string
  aside?: ReactNode
  children: ReactNode
  first?: boolean
}) {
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

function framingLabel(f: AvatarFraming): string {
  return `${f.cropZoom.toFixed(2)}× · ${Math.round(f.focusX)}%, ${Math.round(f.focusY)}%`
}

export function UnifiedStateInspector({
  view,
  st,
  onTilesheet,
  onSelectState,
  stage,
  extraMediaActions
}: {
  view: InspectorView
  st: UnifiedAvatarStudio
  onTilesheet: () => void
  onSelectState: (key: string) => void
  stage: StageTestControls
  extraMediaActions?: ReactNode
}) {
  const { activeState, activePose, isBase, effectiveFraming, hasCrop, avatar, readOnly } = st
  const key = activeState.key
  const label = activeState.label
  const title = VIEWS.find((v) => v.value === view)?.label ?? ''
  const renderers = avatarRenderers()
  const isProcedural = !st.supportsFraming
  const inlineLookSpecs = isProcedural ? st.activeLookSpecs.filter((s) => s.group === 'look') : []
  const motionTabSpecs = isProcedural ? st.activeLookSpecs.filter((s) => s.group !== 'look') : st.activeLookSpecs

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden font-ui text-[11px]">
      <div className="shrink-0 border-b border-line/35 px-3 py-1.5 font-label text-[9.5px] caps-10 text-accent">
        {title}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
        {view === 'media' && (
          <>
            <Section first label="Renderer">
              <div className="flex flex-wrap gap-1">
                {renderers.map((r) => (
                  <Button
                    key={r.id}
                    size="sm"
                    variant={avatar.renderer === r.id ? 'primary' : 'ghost'}
                    disabled={readOnly}
                    title={r.description}
                    onClick={() => st.switchRenderer(r.id)}
                  >
                    {r.label}
                  </Button>
                ))}
              </div>
              <span className="text-[10px] text-faint">{st.info.description}</span>
            </Section>

            {inlineLookSpecs.length > 0 && (
              <Section label={isBase ? `${st.info.label} look` : `${st.info.label} look — ${label}`}>
                <div className="grid grid-cols-1 gap-2.5">
                  <SettingControls
                    specs={inlineLookSpecs}
                    values={st.activeLookValues}
                    onChange={st.changeSetting}
                    changed={st.changedPoseKeys}
                    onReset={isBase || readOnly ? undefined : st.resetSetting}
                    readOnly={readOnly}
                  />
                </div>
                {!isBase && activePose && Object.keys(activePose).length > 0 && !readOnly && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 />}
                    className="self-start"
                    onClick={() => st.clearStateOverride(key)}
                  >
                    Clear state override (use base)
                  </Button>
                )}
              </Section>
            )}

            {st.supportsMedia && (
              <Section label={isProcedural ? 'Fallback clip (optional)' : isBase ? 'Base media' : `State media — ${label}`}>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Images />}
                    disabled={readOnly}
                    onClick={() => void st.pickMediaFor(key, label)}
                  >
                    Vault
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ImagePlus />}
                    disabled={readOnly}
                    onClick={() => void st.importDiskFor(key, label)}
                  >
                    Disk
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Sparkles />}
                    disabled={readOnly}
                    onClick={() => void st.generateFor(key, label)}
                  >
                    Generate
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Grid />} disabled={readOnly} onClick={onTilesheet}>
                    Tilesheet
                  </Button>
                </div>
                {!isBase && activePose && Object.keys(activePose).length > 0 && !readOnly && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 />}
                    className="self-start"
                    onClick={() => st.clearStateOverride(key)}
                  >
                    Clear state override (use base)
                  </Button>
                )}
              </Section>
            )}

            {st.supportsFraming && (
              <>
                <Section
                  label="Live crop framing"
                  aside={
                    <span className={cn('font-data text-[9.5px]', hasCrop ? 'text-tint-cyan' : 'text-faint')}>
                      {hasCrop ? framingLabel(effectiveFraming) : 'Full (1.00×)'}
                    </span>
                  }
                >
                  <span className="text-[10px] text-dim">
                    Drag &amp; scroll directly on the live portrait to frame. Hold Space to pan the outer stage.
                  </span>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" disabled={readOnly} onClick={() => st.applyPreset('full')}>
                      Full
                    </Button>
                    <Button size="sm" variant="ghost" disabled={readOnly} onClick={() => st.applyPreset('upper')}>
                      Upper Body
                    </Button>
                    <Button size="sm" variant="ghost" disabled={readOnly} onClick={() => st.applyPreset('head')}>
                      Head
                    </Button>
                    {hasCrop && !readOnly && (
                      <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={st.resetFraming}>
                        Reset
                      </Button>
                    )}
                  </div>
                </Section>

                <Section label="Orientation (H / V)">
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      active={effectiveFraming.flipX}
                      disabled={readOnly}
                      icon={<FlipHorizontal2 />}
                      onClick={st.toggleFlipX}
                    >
                      Mirror X
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      active={effectiveFraming.flipY}
                      disabled={readOnly}
                      icon={<FlipVertical2 />}
                      onClick={st.toggleFlipY}
                    >
                      Flip Y
                    </Button>
                  </div>
                </Section>
              </>
            )}

            {extraMediaActions && <Section label="Library">{extraMediaActions}</Section>}
          </>
        )}

        {view === 'motion' && (
          <div className="flex flex-col gap-2">
            <span className="text-[10.5px] text-dim">
              {isBase
                ? `Base ${st.info.label.toLowerCase()} settings (motion, lean, mood colour, frames & glances).`
                : `Overrides for "${label}"; unset controls inherit the base.`}
            </span>
            <div className="grid grid-cols-1 gap-2.5">
              <SettingControls
                specs={motionTabSpecs}
                values={st.activeLookValues}
                onChange={st.changeSetting}
                changed={st.changedPoseKeys}
                onReset={isBase || readOnly ? undefined : st.resetSetting}
                readOnly={readOnly}
              />
            </div>
          </div>
        )}

        {view === 'signal' && (
          <TreatmentStackEditor
            avatar={avatar}
            entries={avatar.treatments ?? []}
            onChange={st.setTreatments}
            editing={st.editingPoseKey}
            readOnly={readOnly}
          />
        )}

        {view === 'stage' && (
          <>
            <Section first label="Activity">
              <Segmented value={stage.preview.activity} options={ACTIVITY_OPTIONS} onChange={stage.preview.setActivity} wrap />
            </Section>
            <Section label="Mood pad (energy × warmth)">
              <MoodPad
                value={stage.preview.dials}
                marks={MOODS.map((m) => ({
                  name: m.name,
                  label: m.label,
                  energy: m.energy,
                  warmth: m.warmth,
                  marked: Boolean(avatar.poses?.[m.name])
                }))}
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
                  onClick={() =>
                    void pickPicture(stage.backdrop, { kinds: ['image'], what: 'a test stage backdrop' }).then(
                      (r) => r && stage.setBackdrop(r.id)
                    )
                  }
                >
                  {stage.backdrop ? 'Change' : 'Pick'}
                </Button>
                {stage.backdrop && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<X />}
                    title="Remove backdrop"
                    onClick={() => stage.setBackdrop(null)}
                  />
                )}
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
