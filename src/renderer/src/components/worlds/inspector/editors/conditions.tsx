import { Plus, Trash2 } from 'lucide-react'
import { conditionLeafMetas, defaultCondition, type ConditionKindMeta } from '@shared/game/rules/conditions'
import type { StoryCompareOp, StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { ConditionsListEditor, ConditionsSummary } from '../../../game/params/ConditionsParam'
import { BrowsePick, DraftInput, SliderNumber } from '../../../ui'
import { registerNodeInspector } from '../registry'
import {
  ACTOR_STATUS_OPTIONS,
  COMPARE_OP_OPTIONS,
  DAY_PHASE_OPTIONS,
  Field,
  INP,
  LOGIC_OP_OPTIONS,
  NUM_OP_OPTIONS,
  STANCE_FILTER_OPTIONS,
  WEATHER_OPTIONS,
  type NodeInspectorProps
} from '../shared'

function SharedConditionEditor({ meta, node, onPatchData }: { meta: ConditionKindMeta } & NodeInspectorProps) {
  const condition = node.data.condition ?? defaultCondition(meta.kind)
  return (
    <div className="flex flex-col gap-1.5">
      <Field label={meta.label} hint={meta.description}>
        <ConditionsListEditor
          single
          lockType
          value={[condition]}
          onChange={(next) => onPatchData({ condition: { ...(next[0] ?? condition), type: meta.kind } })}
        />
      </Field>
      <ConditionsSummary value={[condition]} />
    </div>
  )
}

for (const meta of conditionLeafMetas()) {
  registerNodeInspector(`cond_${meta.kind}` as StoryNode['kind'], (props) => (
    <SharedConditionEditor meta={meta} {...props} />
  ))
}

registerNodeInspector('branch', function BranchEditor({ node, opts, onPatchData }) {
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
        <Field label="Operator">
          <BrowsePick
            value={d.op ?? 'is_set'}
            options={COMPARE_OP_OPTIONS}
            placeholder="Op"
            clearable={false}
            onChange={(v) => v && onPatchData({ op: v as StoryCompareOp })}
          />
        </Field>
        {needsValue && (
          <Field label="Expected Value">
            <DraftInput
              value={d.expected ?? ''}
              onValue={(next) => onPatchData({ expected: next })} placeholder="Value" className={INP}
            />
          </Field>
        )}
      </div>
    </div>
  )
})

registerNodeInspector('compound_check', function CompoundCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  const rules = d.rules ?? []
  return (
    <div className="flex flex-col gap-2">
      <Field label="Logic Mode">
        <BrowsePick
          value={d.logicOp ?? 'and'}
          options={LOGIC_OP_OPTIONS}
          placeholder="Logic"
          clearable={false}
          onChange={(v) => v && onPatchData({ logicOp: v as 'and' | 'or' | 'not' })}
        />
      </Field>
      <div className="flex items-center justify-between">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Rules ({rules.length})</span>
        <button
          type="button"
          onClick={() => onPatchData({ rules: [...rules, { flag: '', op: 'is_set', expected: '' }] })}
          className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Add Rule
        </button>
      </div>
      {rules.map((r, idx) => (
        <div key={idx} className="flex flex-col gap-1 border-l-2 border-l-accent/50 tone-well-50 p-1.5">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <BrowsePick
                value={r.flag || null}
                options={opts.flags}
                allowCustom
                placeholder="Flag / var…"
                onChange={(v) => onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, flag: v ?? '' } : x)) })}
              />
            </div>
            <button type="button" onClick={() => onPatchData({ rules: rules.filter((_, i) => i !== idx) })} className="text-dim hover:text-alert cursor-pointer">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <BrowsePick
              value={r.op}
              options={COMPARE_OP_OPTIONS}
              placeholder="Op"
              clearable={false}
              onChange={(v) => v && onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, op: v as StoryCompareOp } : x)) })}
            />
            {r.op !== 'is_set' && r.op !== 'is_unset' ? (
              <DraftInput
                value={r.expected}
                onValue={(next) => onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, expected: next } : x)) })}
                placeholder="Expected"
                className={INP}
              />
            ) : (
              <span className="flex items-center px-1.5 text-[10px] italic text-faint">no value</span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
})

registerNodeInspector('skill_check', function SkillCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_68px] gap-1.5">
        <Field label="Skill / Check">
          <BrowsePick
            value={d.checkId || null}
            options={opts.checks}
            allowCustom
            placeholder="e.g. perception"
            onChange={(v) => onPatchData({ checkId: v ?? '' })}
          />
        </Field>
        <Field label="DC">
          <SliderNumber
            value={d.dc ?? 12}
            min={1}
            max={40}
            onChange={(v) => onPatchData({ dc: v })}
            className="w-full"
          />
        </Field>
      </div>
      {opts.npcs.length > 0 && (
        <Field label="Rolling Actor" hint="blank = active player">
          <BrowsePick
            value={d.actorRef || null}
            options={opts.npcs}
            allowCustom
            placeholder="Active Player"
            onChange={(v) => onPatchData({ actorRef: v || undefined })}
          />
        </Field>
      )}
      <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(d.critBranches)}
          onChange={(e) => onPatchData({ critBranches: e.target.checked })}
        />
        Separate Nat 20 / Nat 1 Crit output ports
      </label>
    </div>
  )
})

registerNodeInspector('has_component', function HasComponentEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="ECS Component Type">
        <BrowsePick
          value={d.requireComponent || null}
          options={opts.components}
          allowCustom
          placeholder="Pick component…"
          onChange={(v) => onPatchData({ requireComponent: v ?? '' })}
        />
      </Field>
      <Field label="Or Specific Catalog Item" hint="optional">
        <BrowsePick
          value={d.itemId || null}
          options={opts.items}
          allowCustom
          placeholder="Any item…"
          onChange={(v) => onPatchData({ itemId: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('stat_check', function StatCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Stat / Resource">
        <BrowsePick
          value={d.statKey || 'hp_pct'}
          options={opts.stats}
          placeholder="Stat"
          allowCustom
          clearable={false}
          onChange={(v) => v && onPatchData({ statKey: v })}
        />
      </Field>
      <div className="grid grid-cols-[1fr_84px] gap-1.5">
        <Field label="Compare">
          <BrowsePick
            value={d.op ?? 'gte'}
            options={NUM_OP_OPTIONS}
            placeholder="Op"
            clearable={false}
            onChange={(v) => v && onPatchData({ op: v as StoryCompareOp })}
          />
        </Field>
        <Field label="Threshold">
          <SliderNumber
            value={d.threshold ?? 50}
            min={0}
            max={100}
            openMax
            onChange={(v) => onPatchData({ threshold: v })}
            className="w-full"
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('location_check', function LocationCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Place">
          <BrowsePick
            value={d.placeKey || null}
            options={opts.places}
            allowCustom
            placeholder="Any Place"
            onChange={(v) => onPatchData({ placeKey: v ?? '' })}
          />
        </Field>
        <Field label="Region">
          <BrowsePick
            value={d.regionKey || null}
            options={opts.regions}
            allowCustom
            placeholder="Any Region"
            onChange={(v) => onPatchData({ regionKey: v ?? '' })}
          />
        </Field>
      </div>
      <Field label="Map" hint="optional">
        <BrowsePick
          value={d.mapId || null}
          options={opts.maps}
          allowCustom
          placeholder="Any Map"
          onChange={(v) => onPatchData({ mapId: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('time_weather_check', function TimeWeatherCheckEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <Field label="Time of Day">
        <BrowsePick
          value={d.dayPhase ?? ''}
          options={DAY_PHASE_OPTIONS}
          placeholder="Time"
          clearable={false}
          onChange={(v) => onPatchData({ dayPhase: (v ?? '') as StoryNodeData['dayPhase'] })}
        />
      </Field>
      <Field label="Weather">
        <BrowsePick
          value={d.weather ?? ''}
          options={[{ value: '', label: 'Any Weather', group: 'Weather' }, ...WEATHER_OPTIONS]}
          placeholder="Weather"
          clearable={false}
          onChange={(v) => onPatchData({ weather: v || undefined })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('faction_check', function FactionCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Faction">
        <BrowsePick
          value={d.factionId || null}
          options={opts.factions}
          allowCustom
          placeholder="Pick Faction…"
          onChange={(v) => onPatchData({ factionId: v ?? '' })}
        />
      </Field>
      <div className="grid grid-cols-[1fr_80px] gap-1.5">
        <Field label="Stance">
          <BrowsePick
            value={d.stance ?? ''}
            options={STANCE_FILTER_OPTIONS}
            placeholder="Stance"
            clearable={false}
            onChange={(v) => onPatchData({ stance: v || undefined })}
          />
        </Field>
        <Field label="Min Power">
          <SliderNumber
            value={d.minPower ?? 0}
            min={0}
            max={100}
            openMax
            onChange={(v) => onPatchData({ minPower: v })}
            className="w-full"
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('actor_status_check', function ActorStatusCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <Field label="Actor / NPC">
        <BrowsePick
          value={d.actorRef || null}
          options={opts.npcs}
          allowCustom
          placeholder="Pick NPC…"
          onChange={(v) => onPatchData({ actorRef: v ?? '' })}
        />
      </Field>
      <Field label="Status">
        <BrowsePick
          value={d.actorStatus ?? 'alive'}
          options={ACTOR_STATUS_OPTIONS}
          placeholder="Status"
          clearable={false}
          onChange={(v) => v && onPatchData({ actorStatus: v as StoryNodeData['actorStatus'] })}
        />
      </Field>
    </div>
  )
})