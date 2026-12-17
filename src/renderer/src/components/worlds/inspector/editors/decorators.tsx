import { resolveLegacyAudioPatch } from '@shared/audio'
import { resolveActiveEffects } from '@shared/visualEffects'
import { VisualEffectsPicker } from '../../../backdrop/VisualEffectsPicker'
import { AudioCuePanel } from '../../../shell/AudioCuePanel'
import { Segmented, SliderNumber } from '../../../ui'
import { VarKeyPicker, VisualChipPicker } from '../pickers'
import { registerNodeCard, type NodeCardBodyProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import { CompareOpBar, Field } from '../shared'
import { StoryLinkInput } from '../StoryLinkInput'
import { FlagCheckCardBody } from './conditions'

function ChanceCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[11px] text-accent">{d.percent ?? 50}% chance to trigger</div>
}

registerNodeCard('gate', { Body: FlagCheckCardBody })
registerNodeCard('chance', { Body: ChanceCardBody })

registerNodeInspector('gate', function GateEditor({ node, opts, onPatchData }) {
  const d = node.data
  const needsValue = Boolean(d.op && d.op !== 'is_set' && d.op !== 'is_unset')
  return (
    <div className="flex flex-col gap-2">
      <Field label="Flag or Variable">
        <VarKeyPicker
          value={d.flag || null}
          options={opts.flags}
          placeholder="Pick or type key…"
          onChange={(v) => onPatchData({ flag: v })}
        />
      </Field>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Condition">
          <CompareOpBar value={d.op ?? 'is_set'} onChange={(op) => onPatchData({ op })} />
        </Field>
        {needsValue && (
          <div className="min-w-[120px] flex-1">
            <Field label="Expected">
              <StoryLinkInput
                value={d.expected ?? ''}
                onValue={(next) => onPatchData({ expected: next })}
                placeholder="Value or {{var}}"
              />
            </Field>
          </div>
        )}
      </div>
      <Field label="Require ECS Component" hint="optional">
        <VisualChipPicker
          value={d.requireComponent || null}
          options={opts.components}
          allowCustom
          placeholder="Any (none required)"
          onChange={(v) => onPatchData({ requireComponent: v })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('inverter', function InverterEditor() {
  return <p className="text-[11px] text-dim">Runs the child path and flips Pass ↔ Fail for parent Selector/Sequence nodes.</p>
})

registerNodeInspector('once', function OnceEditor({ node, opts, onPatchData }) {
  return (
    <Field label="Once Key" hint="blank = node ID">
      <VarKeyPicker
        value={node.data.onceKey || null}
        options={opts.flags}
        placeholder={node.id}
        onChange={(v) => onPatchData({ onceKey: v })}
      />
    </Field>
  )
})

registerNodeInspector('repeater', function RepeaterEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[84px_1fr] gap-1.5">
      <Field label="Max Loops">
        <SliderNumber
          value={d.repeatCount ?? 2}
          min={1}
          max={50}
          onChange={(v) => onPatchData({ repeatCount: Math.max(1, v) })}
          className="w-full"
        />
      </Field>
      <Field label="While Flag Truthy" hint="optional">
        <VarKeyPicker
          value={d.whileFlag || null}
          options={opts.flags}
          placeholder="Fixed count"
          onChange={(v) => onPatchData({ whileFlag: v })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('chance', function ChanceEditor({ node, onPatchData }) {
  const pct = Math.max(0, Math.min(100, node.data.percent ?? 50))
  return (
    <Field label="Hit Chance" hint={`${pct}% hit · ${100 - pct}% miss`}>
      <SliderNumber
        value={pct}
        min={0}
        max={100}
        onChange={(v) => onPatchData({ percent: Math.max(0, Math.min(100, v)) })}
        className="w-full"
      />
    </Field>
  )
})

registerNodeInspector('delay', function DelayEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[88px_1fr] gap-1.5">
      <Field label="Hold (ms)">
        <SliderNumber
          value={d.durationMs ?? 900}
          min={100}
          max={5000}
          step={100}
          openMax
          onChange={(v) => onPatchData({ durationMs: Math.max(100, v) })}
          className="w-full"
        />
      </Field>
      <Field label="Caption" hint="optional">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Beat caption…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('force_result', function ForceResultEditor({ node, onPatchData }) {
  return (
    <Field label="Forced Return Status">
      <Segmented
        value={node.data.forceStatus ?? 'pass'}
        options={[
          { value: 'pass', label: 'Always Pass' },
          { value: 'fail', label: 'Always Fail' }
        ]}
        onChange={(forceStatus) => onPatchData({ forceStatus })}
      />
    </Field>
  )
})

registerNodeInspector('mood_scope', function MoodScopeEditor({ node, onPatchData }) {
  const d = node.data
  const activeEffects = resolveActiveEffects({
    weather: d.weather,
    moodPreset: d.moodPreset,
    moodStrength: d.moodStrength,
    effects: d.effects
  })
  const audioValue = resolveLegacyAudioPatch(d.audio, d.ambientTrack)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Scoped Visual Effects</span>
        <VisualEffectsPicker
          effects={activeEffects}
          compact
          onChange={(effects) =>
            onPatchData({
              effects: effects.length ? effects : undefined,
              weather: undefined,
              moodPreset: undefined,
              moodStrength: undefined
            })
          }
        />
      </div>
      <div className="flex flex-col gap-1 border-t border-line/40 pt-2.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Scoped Soundscape</span>
        <AudioCuePanel
          value={audioValue}
          onChange={(audio) =>
            onPatchData({
              audio,
              ambientTrack: undefined
            })
          }
        />
      </div>
    </div>
  )
})

registerNodeInspector('cooldown', function CooldownEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[1fr_84px] gap-1.5">
      <Field label="Cooldown Key">
        <VarKeyPicker
          value={d.cooldownKey || null}
          options={opts.flags}
          placeholder={node.id}
          onChange={(v) => onPatchData({ cooldownKey: v })}
        />
      </Field>
      <Field label="Minutes">
        <SliderNumber
          value={d.cooldownMinutes ?? 60}
          min={1}
          max={480}
          openMax
          onChange={(v) => onPatchData({ cooldownMinutes: Math.max(1, v) })}
          className="w-full"
        />
      </Field>
    </div>
  )
})
