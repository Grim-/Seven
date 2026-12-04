import type { ZoneMoodPreset } from '@shared/game/components'
import type { StoryCompareOp } from '@shared/game/storyboards'
import { BrowsePick, DraftInput, SliderNumber } from '../../../ui'
import { LinkInlineEdit } from '../../../data/LinkInlineEdit'
import { registerNodeInspector } from '../registry'
import { COMPARE_OP_OPTIONS, Field, INP, MOOD_OPTIONS } from '../shared'

registerNodeInspector('gate', function GateEditor({ node, opts, onPatchData }) {
  const d = node.data
  const needsValue = Boolean(d.op && d.op !== 'is_set' && d.op !== 'is_unset')
  return (
    <div className="flex flex-col gap-2">
      <Field label="Flag or Variable">
        <BrowsePick
          value={d.flag || null}
          options={opts.flags}
          allowCustom
          placeholder="Pick or type key…"
          onChange={(v) => onPatchData({ flag: v ?? '' })}
        />
      </Field>
      <div className={needsValue ? 'grid grid-cols-2 gap-1.5' : ''}>
        <Field label="Condition">
          <BrowsePick
            value={d.op ?? 'is_set'}
            options={COMPARE_OP_OPTIONS}
            placeholder="Op"
            clearable={false}
            onChange={(v) => v && onPatchData({ op: v as StoryCompareOp })}
          />
        </Field>
        {needsValue && (
          <Field label="Expected">
            <DraftInput
              value={d.expected ?? ''}
              onValue={(next) => onPatchData({ expected: next })} placeholder="Value" className={INP}
            />
          </Field>
        )}
      </div>
      <Field label="Require ECS Component" hint="optional">
        <BrowsePick
          value={d.requireComponent || null}
          options={opts.components}
          allowCustom
          placeholder="Any (none required)"
          onChange={(v) => onPatchData({ requireComponent: v ?? '' })}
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
      <BrowsePick
        value={node.data.onceKey || null}
        options={opts.flags}
        allowCustom
        placeholder={node.id}
        onChange={(v) => onPatchData({ onceKey: v ?? '' })}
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
        <BrowsePick
          value={d.whileFlag || null}
          options={opts.flags}
          allowCustom
          placeholder="Fixed count"
          onChange={(v) => onPatchData({ whileFlag: v ?? '' })}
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
        <LinkInlineEdit
          value={d.caption ?? ''}
          onSave={(caption) => onPatchData({ caption })}
          placeholder="Beat caption…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('force_result', function ForceResultEditor({ node, onPatchData }) {
  return (
    <Field label="Forced Return Status">
      <BrowsePick
        value={node.data.forceStatus ?? 'pass'}
        options={[
          { value: 'pass', label: 'Always Succeed (Pass)', group: 'Force' },
          { value: 'fail', label: 'Always Fail (Fail)', group: 'Force' }
        ]}
        placeholder="Status"
        clearable={false}
        onChange={(v) => v && onPatchData({ forceStatus: v as 'pass' | 'fail' })}
      />
    </Field>
  )
})

registerNodeInspector('mood_scope', function MoodScopeEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <Field label="Mood Glow">
        <BrowsePick
          value={d.moodPreset ?? 'hearth'}
          options={MOOD_OPTIONS}
          placeholder="Mood"
          clearable={false}
          onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
        />
      </Field>
      <Field label="Ambient Track">
        <BrowsePick
          value={d.ambientTrack || null}
          options={opts.audio}
          allowCustom
          placeholder="Optional…"
          onChange={(v) => onPatchData({ ambientTrack: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('cooldown', function CooldownEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[1fr_84px] gap-1.5">
      <Field label="Cooldown Key">
        <BrowsePick
          value={d.cooldownKey || null}
          options={opts.flags}
          allowCustom
          placeholder={node.id}
          onChange={(v) => onPatchData({ cooldownKey: v ?? '' })}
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