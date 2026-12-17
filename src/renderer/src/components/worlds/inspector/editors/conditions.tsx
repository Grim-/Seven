import { Check, Compass, Globe, MapPin, Plus, Shield, Skull, Trash2 } from 'lucide-react'
import { conditionLeafMetas, defaultCondition, type ConditionKindMeta } from '@shared/game/rules/conditions'
import type { StoryNode, StoryNodeData } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { ConditionsListEditor, ConditionsSummary } from '../../../game/params/ConditionsParam'
import { Segmented, SliderNumber } from '../../../ui'
import { VarKeyPicker, VisualActorPicker, VisualChipPicker, VisualEntityPicker, VisualItemPicker } from '../pickers'
import { registerNodeCard, type NodeCardBodyProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import {
  CompareOpBar,
  DAY_PHASE_OPTIONS,
  Field,
  STANCE_FILTER_OPTIONS,
  WEATHER_OPTIONS,
  type NodeInspectorProps
} from '../shared'
import { StoryLinkInput } from '../StoryLinkInput'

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

/** `If <flag> <op> <expected>`: the card of every node that checks one flag (Flag / Var Check, Gate). */
export function FlagCheckCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return (
    <div className="text-[10.5px] text-ink">
      If <span className="font-data text-accent">{d.flag || '(unset)'}</span>{' '}
      {d.op && d.op !== 'is_set' ? `${d.op} ${d.expected ?? ''}` : ''}
    </div>
  )
}

function SkillCheckCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return (
    <div className="font-data text-[11px] text-alert">
      Roll {d.checkId || 'd20'} vs DC {d.dc ?? 12}
    </div>
  )
}

registerNodeCard('branch', { Body: FlagCheckCardBody })
registerNodeCard('skill_check', { Body: SkillCheckCardBody })

registerNodeInspector('branch', function BranchEditor({ node, opts, onPatchData }) {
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
        <Field label="Operator">
          <CompareOpBar value={d.op ?? 'is_set'} onChange={(op) => onPatchData({ op })} />
        </Field>
        {needsValue && (
          <div className="min-w-[120px] flex-1">
            <Field label="Expected Value">
              <StoryLinkInput
                value={d.expected ?? ''}
                onValue={(next) => onPatchData({ expected: next })}
                placeholder="Value or {{var}}"
              />
            </Field>
          </div>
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
        <Segmented
          value={d.logicOp ?? 'and'}
          options={[
            { value: 'and', label: 'ALL (AND)' },
            { value: 'or', label: 'ANY (OR)' },
            { value: 'not', label: 'NONE (NOT)' }
          ]}
          onChange={(logicOp) => onPatchData({ logicOp })}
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
              <VarKeyPicker
                value={r.flag || null}
                options={opts.flags}
                placeholder="Flag / var…"
                onChange={(v) => onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, flag: v } : x)) })}
              />
            </div>
            <button type="button" onClick={() => onPatchData({ rules: rules.filter((_, i) => i !== idx) })} className="text-dim hover:text-alert cursor-pointer">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <CompareOpBar
              value={r.op}
              onChange={(op) => onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, op } : x)) })}
            />
            {r.op !== 'is_set' && r.op !== 'is_unset' && (
              <StoryLinkInput
                value={r.expected}
                onValue={(next) => onPatchData({ rules: rules.map((x, i) => (i === idx ? { ...x, expected: next } : x)) })}
                placeholder="Expected"
              />
            )}
          </div>
        </div>
      ))}
    </div>
  )
})

registerNodeInspector('skill_check', function SkillCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  const mode = d.againstMode ?? 'dc'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Against">
        <Segmented
          value={mode}
          options={[
            { value: 'dc', label: 'Fixed DC' },
            { value: 'creature', label: 'Opposed Creature' }
          ]}
          onChange={(againstMode) => onPatchData({ againstMode })}
        />
      </Field>
      <div className={mode === 'dc' ? 'grid grid-cols-[1fr_72px] gap-1.5' : ''}>
        <Field label="Skill / Check">
          <VisualChipPicker
            value={d.checkId || null}
            options={opts.checks}
            allowCustom
            placeholder="e.g. perception"
            onChange={(v) => onPatchData({ checkId: v })}
          />
        </Field>
        {mode === 'dc' && (
          <Field label="DC">
            <SliderNumber
              value={d.dc ?? 12}
              min={1}
              max={40}
              onChange={(v) => onPatchData({ dc: v })}
              className="w-full"
            />
          </Field>
        )}
      </div>
      {mode === 'creature' && (
        <div className="flex flex-col gap-2">
          <Field label="Opposing Creature">
            <VisualEntityPicker
              value={d.creatureId || null}
              options={opts.monsters}
              refPrefix="monster"
              icon={<Skull className="h-3.5 w-3.5 text-alert" />}
              allowCustom
              placeholder="Pick creature / NPC…"
              onChange={(v) => onPatchData({ creatureId: v || undefined })}
            />
          </Field>
          <Field label="Opponent Check" hint="blank = same">
            <VisualChipPicker
              value={d.creatureCheckId || null}
              options={opts.checks}
              allowCustom
              placeholder="Same check"
              onChange={(v) => onPatchData({ creatureCheckId: v || undefined })}
            />
          </Field>
        </div>
      )}
      <Field label="Rolling Actor" hint="default = Player">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          placeholder="Player (Live)"
          onChange={(v) => onPatchData({ actorRef: v || undefined })}
        />
      </Field>
      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
        <Field label="On Pass Note" hint="shown & passed to agent">
          <StoryLinkInput
            value={d.passNote ?? ''}
            onValue={(passNote) => onPatchData({ passNote: passNote || undefined })}
            placeholder="What happens when the check succeeds…"
          />
        </Field>
        <Field label="On Fail Note" hint="shown & passed to agent">
          <StoryLinkInput
            value={d.failNote ?? ''}
            onValue={(failNote) => onPatchData({ failNote: failNote || undefined })}
            placeholder="What happens when the check fails…"
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {mode === 'dc' && (
          <button
            type="button"
            onClick={() => onPatchData({ hideDc: !d.hideDc })}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
              d.hideDc ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {d.hideDc && <Check className="h-3 w-3" />}
            Hide DC until rolled
          </button>
        )}
        <button
          type="button"
          onClick={() => onPatchData({ critBranches: !d.critBranches })}
          className={cn(
            'inline-flex items-center gap-1.5 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.critBranches ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.critBranches && <Check className="h-3 w-3" />}
          Nat 20 / Nat 1 Crit ports
        </button>
      </div>
    </div>
  )
})

registerNodeInspector('has_component', function HasComponentEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="ECS Component Type">
        <VisualChipPicker
          value={d.requireComponent || null}
          options={opts.components}
          allowCustom
          placeholder="Pick component…"
          onChange={(v) => onPatchData({ requireComponent: v })}
        />
      </Field>
      <Field label="Or Specific Catalog Item" hint="optional">
        <VisualItemPicker
          value={d.itemId || null}
          options={opts.items}
          placeholder="Any item…"
          onChange={(v) => onPatchData({ itemId: v })}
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
        <VisualChipPicker
          value={d.statKey || 'hp_pct'}
          options={opts.stats}
          allowCustom
          clearable={false}
          placeholder="Stat"
          onChange={(v) => v && onPatchData({ statKey: v })}
        />
      </Field>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Compare">
          <CompareOpBar numericOnly value={d.op ?? 'gte'} onChange={(op) => onPatchData({ op })} />
        </Field>
        <div className="w-24">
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
    </div>
  )
})

registerNodeInspector('location_check', function LocationCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Place">
        <VisualEntityPicker
          value={d.placeKey || null}
          options={opts.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Any Place"
          onChange={(v) => onPatchData({ placeKey: v })}
        />
      </Field>
      <Field label="Region">
        <VisualEntityPicker
          value={d.regionKey || null}
          options={opts.regions}
          icon={<Compass className="h-3.5 w-3.5 text-tint-cyan" />}
          allowCustom
          placeholder="Any Region"
          onChange={(v) => onPatchData({ regionKey: v })}
        />
      </Field>
      <Field label="Map" hint="optional">
        <VisualEntityPicker
          value={d.mapId || null}
          options={opts.maps}
          refPrefix="map"
          icon={<Globe className="h-3.5 w-3.5 text-dim" />}
          allowCustom
          placeholder="Any Map"
          onChange={(v) => onPatchData({ mapId: v })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('time_weather_check', function TimeWeatherCheckEditor({ node, onPatchData }) {
  const d = node.data
  const phase = d.dayPhase ?? ''
  const weather = d.weather ?? ''
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Time of Day">
        <div className="flex flex-wrap gap-1">
          {DAY_PHASE_OPTIONS.map((opt) => (
            <button
              key={opt.value || 'any'}
              type="button"
              onClick={() => onPatchData({ dayPhase: opt.value as StoryNodeData['dayPhase'] })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                phase === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Weather">
        <div className="flex flex-wrap gap-1">
          {[{ value: '', label: 'Any' }, ...WEATHER_OPTIONS].map((opt) => (
            <button
              key={opt.value || 'any'}
              type="button"
              onClick={() => onPatchData({ weather: opt.value || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                weather === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  )
})

registerNodeInspector('faction_check', function FactionCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  const stance = d.stance ?? ''
  return (
    <div className="flex flex-col gap-2">
      <Field label="Faction">
        <VisualEntityPicker
          value={d.factionId || null}
          options={opts.factions}
          icon={<Shield className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Faction…"
          onChange={(v) => onPatchData({ factionId: v })}
        />
      </Field>
      <div className="w-28">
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
      <Field label="Stance">
        <div className="flex flex-wrap gap-1">
          {STANCE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value || 'any'}
              type="button"
              onClick={() => onPatchData({ stance: opt.value || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                stance === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Field>
    </div>
  )
})

registerNodeInspector('actor_status_check', function ActorStatusCheckEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Actor (Player, Party, or NPC)">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          placeholder="Pick Player, Party, or NPC…"
          onChange={(v) => onPatchData({ actorRef: v })}
        />
      </Field>
      <Field label="Status">
        <Segmented
          value={d.actorStatus ?? 'alive'}
          options={[
            { value: 'alive', label: 'Alive' },
            { value: 'dead', label: 'Dead' },
            { value: 'in_party', label: 'In Party' },
            { value: 'present', label: 'Present' }
          ]}
          onChange={(actorStatus) => onPatchData({ actorStatus: actorStatus as StoryNodeData['actorStatus'] })}
        />
      </Field>
    </div>
  )
})
