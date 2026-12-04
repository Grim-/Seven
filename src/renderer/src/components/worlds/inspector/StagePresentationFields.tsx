import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import type { StageCameraMove, StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { stageFxDefs } from '../../play/storyboard/fx/registry'
import '../../play/storyboard/fx/all'
import { stageLayouts } from '../../play/storyboard/layouts'
import '../../play/storyboard/layouts/all'
import { BrowsePick, SliderNumber, type BrowseOption } from '../../ui'
import { ArtField, Field, MOOD_OPTIONS, WEATHER_OPTIONS } from './shared'

const CAMERA_OPTIONS: BrowseOption[] = [
  { value: 'none', label: 'Locked Off', group: 'Camera' },
  { value: 'zoom_in', label: 'Slow Push In', group: 'Camera' },
  { value: 'zoom_out', label: 'Slow Pull Back', group: 'Camera' },
  { value: 'pan_left', label: 'Drift Left', group: 'Camera' },
  { value: 'pan_right', label: 'Drift Right', group: 'Camera' },
  { value: 'drift_up', label: 'Drift Up', group: 'Camera' }
]

function fxOptions(group: string): BrowseOption[] {
  return stageFxDefs().map((fx) => ({ value: fx.id, label: fx.label, group, note: fx.description }))
}

/**
 * The staging every presentation node shares: its own art, its layout skin, the transitions it
 * plays coming in and going out, camera drift, cinematic bars and pacing — so one node can fade
 * up, hold and fade out on its own instead of needing a curtain node either side of it.
 */
export function StagePresentationFields({
  node,
  boardTitle,
  onPatchData
}: {
  node: StoryNode
  boardTitle: string
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const [open, setOpen] = useState(false)
  const d = node.data
  const layouts = stageLayouts(node.kind)
  const enterFx = d.enterFx || 'fade'
  const exitFx = d.exitFx || 'none'

  return (
    <div className="border-t border-line/35 pt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-1 text-left font-label text-[9.5px] font-bold caps-8 text-accent-soft hover:text-ink cursor-pointer"
      >
        <span className="flex items-center gap-1">
          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          <span>Staging &amp; Transitions</span>
        </span>
        <span className="font-data text-[9.5px] text-dim">
          {enterFx} → {exitFx}
        </span>
      </button>

      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <ArtField node={node} boardTitle={boardTitle} fieldKey="frameImage" label="Frame Art" onPatchData={onPatchData} />
          <ArtField
            node={node}
            boardTitle={boardTitle}
            fieldKey="overlayImage"
            label="Foreground Overlay"
            onPatchData={onPatchData}
          />

          {layouts.length > 1 && (
            <Field label="Layout Skin" hint={`${layouts.length} available`}>
              <BrowsePick
                value={d.layout || layouts[0].id}
                options={layouts.map((l) => ({ value: l.id, label: l.label, group: 'Layout', note: l.description }))}
                placeholder="Layout"
                clearable={false}
                onChange={(v) => v && onPatchData({ layout: v })}
              />
            </Field>
          )}

          <div className="grid grid-cols-[1fr_96px] gap-1.5">
            <Field label="Enter Transition">
              <BrowsePick
                value={enterFx}
                options={fxOptions('Enter')}
                placeholder="Transition"
                clearable={false}
                onChange={(v) => v && onPatchData({ enterFx: v })}
              />
            </Field>
            <Field label="Enter (ms)">
              <SliderNumber
                value={d.enterMs ?? 260}
                min={0}
                max={2000}
                step={20}
                onChange={(v) => onPatchData({ enterMs: Math.max(0, v) })}
                className="w-full"
              />
            </Field>
          </div>

          <div className="grid grid-cols-[1fr_96px] gap-1.5">
            <Field label="Exit Transition">
              <BrowsePick
                value={exitFx}
                options={fxOptions('Exit')}
                placeholder="Transition"
                clearable={false}
                onChange={(v) => v && onPatchData({ exitFx: v })}
              />
            </Field>
            <Field label="Exit (ms)">
              <SliderNumber
                value={d.exitMs ?? 0}
                min={0}
                max={2000}
                step={20}
                onChange={(v) => onPatchData({ exitMs: Math.max(0, v) })}
                className="w-full"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <Field label="Weather" hint="while on stage">
              <BrowsePick
                value={d.weather || null}
                options={WEATHER_OPTIONS}
                placeholder="Carry on"
                onChange={(v) => onPatchData({ weather: v ?? undefined })}
              />
            </Field>
            <Field label="Mood Light">
              <BrowsePick
                value={d.moodPreset ?? 'none'}
                options={MOOD_OPTIONS}
                placeholder="Mood"
                clearable={false}
                onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
              />
            </Field>
          </div>

          <Field label="Ambient Track" hint="plays as this node opens">
            <BrowsePick
              value={d.ambientTrack || null}
              options={[]}
              allowCustom
              placeholder="Carry on"
              onChange={(v) => onPatchData({ ambientTrack: v ?? undefined })}
            />
          </Field>

          <Field label="Camera Drift" hint="while this node holds the stage">
            <BrowsePick
              value={d.cameraMove ?? 'none'}
              options={CAMERA_OPTIONS}
              placeholder="Locked Off"
              clearable={false}
              onChange={(v) => v && onPatchData({ cameraMove: v as StageCameraMove })}
            />
          </Field>

          <Field label="Hold Then Continue" hint={d.autoAdvanceMs ? `${(d.autoAdvanceMs / 1000).toFixed(1)}s` : 'wait for the player'}>
            <SliderNumber
              value={d.autoAdvanceMs ?? 0}
              min={0}
              max={20000}
              step={250}
              openMax
              onChange={(v) => onPatchData({ autoAdvanceMs: Math.max(0, v) })}
              className="w-full"
            />
          </Field>

          <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
            <input
              type="checkbox"
              checked={d.letterbox === true}
              onChange={(e) => onPatchData({ letterbox: e.target.checked })}
            />
            Cinematic letterbox bars
          </label>

          <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
            <input
              type="checkbox"
              checked={d.typewriter === true}
              onChange={(e) => onPatchData({ typewriter: e.target.checked })}
            />
            Type the prose out character by character
          </label>

          {d.typewriter && (
            <Field label="Type Speed" hint={`${d.typeSpeedMs ?? 16}ms per character`}>
              <SliderNumber
                value={d.typeSpeedMs ?? 16}
                min={4}
                max={120}
                onChange={(v) => onPatchData({ typeSpeedMs: Math.max(4, v) })}
                className="w-full"
              />
            </Field>
          )}
        </div>
      )}
    </div>
  )
}
