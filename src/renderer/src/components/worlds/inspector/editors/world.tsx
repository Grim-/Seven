import {
  BookOpen,
  Check,
  Compass,
  Crown,
  Flame,
  Globe,
  KeyRound,
  Layers,
  MapPin,
  Package,
  Radio,
  Shield,
  Skull,
  Zap
} from 'lucide-react'
import { affordancesOf, createComponents, verbLabel } from '@shared/game/core'
import { Effects } from '@shared/game/components'
import { mapObjects } from '@shared/maps'
import { engine } from '../../../../lib/ipc'
import { useLive } from '../../../../lib/useLive'
import { Pieces } from '../../../game/parts/Pieces'
import { BrowsePick } from '../../../ui/BrowsePick'
import type { StoryNodeData } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { useKindEntries } from '../../../../views/data/useKindEntries'
import { Segmented, SliderNumber } from '../../../ui'
import { StoryboardSelect } from '../../../game/StoryboardSelect'
import { WorldMutationListEditor } from '../../StoryNodeMutationEditor'
import {
  VarKeyPicker,
  VisualActorPicker,
  VisualEntityPicker,
  VisualMultiItemPicker
} from '../pickers'
import { registerNodeCard, type NodeCardBodyProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import { Field, STANCE_FILTER_OPTIONS, TXT } from '../shared'

const CLOCK_PRESETS: readonly { label: string; mins: number }[] = [
  { label: '+15m', mins: 15 },
  { label: '+1h', mins: 60 },
  { label: '+4h', mins: 240 },
  { label: '+8h', mins: 480 }
]
import { StoryLinkInput, StoryMarkdownInput } from '../StoryLinkInput'

function TriggerLootCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[10.5px] text-ok">Roll loot: {d.lootTableId || '(unset)'}</div>
}

function TriggerCombatCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[10.5px] text-alert">Start combat{d.monsterId ? `: ${d.monsterId}` : ''}</div>
}

function WorldMutationCardBody({ node: { data: d } }: NodeCardBodyProps) {
  const count = d.mutations?.length ?? 0
  return <div className="line-clamp-2 text-[10.5px] text-ok">{count ? `${count} world mutation(s)` : 'Add mutations in Inspector'}</div>
}

registerNodeCard('trigger_loot', { Body: TriggerLootCardBody })
registerNodeCard('trigger_combat', { Body: TriggerCombatCardBody })
registerNodeCard('world_mutation', { Body: WorldMutationCardBody })

registerNodeInspector('trigger_loot', function TriggerLootEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Loot Table">
        <VisualEntityPicker
          value={d.lootTableId || null}
          options={opts.lootTables}
          icon={<Package className="h-3.5 w-3.5 text-ok" />}
          allowCustom
          placeholder="Pick Loot Table…"
          onChange={(v) => onPatchData({ lootTableId: v })}
        />
      </Field>
      <Field label="Recipient Actor" hint="default = Player">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          allowMultiParty
          placeholder="Player (Live)"
          onChange={(v) => onPatchData({ actorRef: v || undefined })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('trigger_combat', function TriggerCombatEditor({ node, opts, onPatchData }) {
  return (
    <Field label="Enemy Creature / Blueprint" hint="optional">
      <VisualEntityPicker
        value={node.data.monsterId || null}
        options={opts.monsters}
        refPrefix="monster"
        icon={<Skull className="h-3.5 w-3.5 text-alert" />}
        allowCustom
        placeholder="Current encounter / pick enemy…"
        onChange={(v) => onPatchData({ monsterId: v })}
      />
    </Field>
  )
})

registerNodeInspector('dialogue', function DialogueEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Speaker (NPC / Character)">
        <VisualActorPicker
          value={d.speakerRef || null}
          options={opts.actors}
          placeholder="Pick Speaker…"
          onChange={(v) => onPatchData({ speakerRef: v })}
        />
      </Field>
      <Field label="Opening Line" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.openingLine ?? ''}
          onValue={(openingLine) => onPatchData({ openingLine })}
          placeholder="First line spoken by this character…"
          className={`${TXT} font-serif`}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('meta_event', function MetaEventEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="World Meta-Event">
        <VisualEntityPicker
          value={d.eventId || null}
          options={opts.events}
          icon={<Flame className="h-3.5 w-3.5 text-alert" />}
          allowCustom
          placeholder="Pick Meta-Event…"
          onChange={(v) => onPatchData({ eventId: v })}
        />
      </Field>
      <button
        type="button"
        onClick={() => onPatchData({ autoBegin: d.autoBegin === false })}
        className={cn(
          'inline-flex items-center gap-1.5 self-start border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
          d.autoBegin !== false
            ? 'border-accent bg-accent/15 text-accent'
            : 'border-line/45 tone-well-60 text-dim hover:text-ink'
        )}
      >
        {d.autoBegin !== false && <Check className="h-3 w-3" />}
        Auto-begin confrontation
      </button>
    </div>
  )
})

registerNodeInspector('travel_map', function TravelMapEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target World" hint="blank = current">
        <VisualEntityPicker
          value={d.targetWorldId || null}
          options={opts.worlds}
          refPrefix="world"
          icon={<Globe className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Current World"
          onChange={(v) => onPatchData({ targetWorldId: v })}
        />
      </Field>
      <Field label="Destination Place">
        <VisualEntityPicker
          value={d.placeKey || null}
          options={opts.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onPatchData({ placeKey: v })}
        />
      </Field>
      <Field label="Destination Map" hint="optional">
        <VisualEntityPicker
          value={d.mapId || null}
          options={opts.maps}
          refPrefix="map"
          icon={<Compass className="h-3.5 w-3.5 text-tint-cyan" />}
          allowCustom
          placeholder="Auto from Place"
          onChange={(v) => onPatchData({ mapId: v })}
        />
      </Field>
      <div className="w-28">
        <Field label="Travel Time (min)">
          <SliderNumber
            value={d.travelMinutes ?? 0}
            min={0}
            max={480}
            openMax
            onChange={(v) => onPatchData({ travelMinutes: Math.max(0, v) })}
            className="w-full"
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('advance_clock', function AdvanceClockEditor({ node, onPatchData }) {
  const d = node.data
  const mode = d.restKind ?? 'none'
  const mins = d.clockAdvanceMinutes ?? 60
  return (
    <div className="flex flex-col gap-2">
      <Field label="Rest Mode">
        <Segmented
          value={mode}
          options={[
            { value: 'none', label: 'Advance Clock' },
            { value: 'short', label: 'Short Rest' },
            { value: 'long', label: 'Long Rest' }
          ]}
          onChange={(restKind) => onPatchData({ restKind: restKind as StoryNodeData['restKind'] })}
        />
      </Field>
      {mode === 'none' && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-28">
            <Field label="Minutes">
              <SliderNumber
                value={mins}
                min={1}
                max={480}
                openMax
                onChange={(v) => onPatchData({ clockAdvanceMinutes: Math.max(1, v) })}
                className="w-full"
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1 pb-0.5">
            {CLOCK_PRESETS.map((p) => (
              <button
                key={p.mins}
                type="button"
                onClick={() => onPatchData({ clockAdvanceMinutes: p.mins })}
                className={cn(
                  'h-7 border px-2 font-data text-[10.5px] font-semibold cursor-pointer',
                  mins === p.mins
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
})

registerNodeInspector('faction_shift', function FactionShiftEditor({ node, opts, onPatchData }) {
  const d = node.data
  const stance = d.stance ?? ''
  return (
    <div className="flex flex-col gap-2.5">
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
        <Field label="± Power">
          <SliderNumber
            value={d.powerDelta ?? 5}
            min={-50}
            max={50}
            onChange={(v) => onPatchData({ powerDelta: v })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="Set Stance" hint="optional">
        <div className="flex flex-wrap gap-1">
          {STANCE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value || 'keep'}
              type="button"
              onClick={() => onPatchData({ stance: opt.value || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                stance === opt.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {opt.value ? opt.label : 'Unchanged'}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Board Notice" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.boardMessage ?? ''}
          onValue={(boardMessage) => onPatchData({ boardMessage })}
          placeholder="Rumor or decree posted to World Board…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('faction_authority', function FactionAuthorityEditor({ node, opts, onPatchData }) {
  const d = node.data
  const action = d.authorityAction ?? 'grant'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Action">
        <Segmented
          value={action}
          options={[
            { value: 'grant', label: 'Grant Authority' },
            { value: 'revoke', label: 'Revoke Authority' }
          ]}
          onChange={(authorityAction) => onPatchData({ authorityAction })}
        />
      </Field>
      <Field label="Faction">
        <VisualEntityPicker
          value={d.factionId || null}
          options={opts.factions}
          icon={<Crown className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Faction…"
          onChange={(v) => onPatchData({ factionId: v })}
        />
      </Field>
      <Field label="Target Character">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          placeholder="Player"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      {action === 'grant' && (
        <>
          <Field label="Authority Title">
            <StoryLinkInput
              value={d.authorityTitle ?? 'Commander'}
              onValue={(authorityTitle) => onPatchData({ authorityTitle })}
              placeholder="Commander / Steward / Envoy…"
            />
          </Field>
          <Field label="Rank">
            <Segmented
              value={d.authorityRank ?? 'officer'}
              options={[
                { value: 'envoy', label: 'Envoy' },
                { value: 'officer', label: 'Officer' },
                { value: 'steward', label: 'Steward' },
                { value: 'leader', label: 'Leader' }
              ]}
              onChange={(authorityRank) => onPatchData({ authorityRank })}
            />
          </Field>
        </>
      )}
    </div>
  )
})

registerNodeInspector('unlock_knowledge', function UnlockKnowledgeEditor({ node, opts, onPatchData }) {
  const d = node.data
  const knownKeys = opts.flags
    .filter((o) => o.value.startsWith('knowledge_'))
    .map((o) => ({ value: o.value.slice('knowledge_'.length), label: o.value.slice('knowledge_'.length), group: 'Unlocked Lore' }))
  return (
    <div className="flex flex-col gap-2">
      <Field label="Knowledge / Lore Key">
        <VarKeyPicker
          value={d.knowledgeKey || null}
          options={knownKeys}
          placeholder="lore_key"
          onChange={(v) => onPatchData({ knowledgeKey: v })}
        />
      </Field>
      <Field label="Codex Toast" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.text ?? ''}
          onValue={(text) => onPatchData({ text })}
          placeholder="Summary shown when unlocked…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('log_almanac', function LogAlmanacEditor({ node, onPatchData }) {
  return (
    <Field label="Almanac Entry" hint="recorded to World Board & Chronicle">
      <StoryMarkdownInput
        compact
        value={node.data.text ?? ''}
        onValue={(text) => onPatchData({ text })}
        placeholder="The bells of the Sunken Citadel tolled at dusk…"
        className={`${TXT} font-serif`}
      />
    </Field>
  )
})

registerNodeInspector('update_place', function UpdatePlaceEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="World Place">
        <VisualEntityPicker
          value={d.placeKey || null}
          options={opts.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onPatchData({ placeKey: v })}
        />
      </Field>
      <Field label="Current State (Now)" hint="optional">
        <StoryMarkdownInput
          compact
          value={d.placeNow ?? ''}
          onValue={(placeNow) => onPatchData({ placeNow })}
          placeholder="What is happening here right now…"
          className={TXT}
        />
      </Field>
      <Field label="Appearance (Looks)" hint="optional">
        <StoryMarkdownInput
          compact
          value={d.placeLooks ?? ''}
          onValue={(placeLooks) => onPatchData({ placeLooks })}
          placeholder="Updated visual description…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('update_region', function UpdateRegionEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="World Region">
        <VisualEntityPicker
          value={d.regionKey || null}
          options={opts.regions}
          icon={<Globe className="h-3.5 w-3.5 text-tint-cyan" />}
          allowCustom
          placeholder="Pick Region…"
          onChange={(v) => onPatchData({ regionKey: v })}
        />
      </Field>
      <Field label="Updated Region Summary">
        <StoryMarkdownInput
          compact
          value={d.regionSummary ?? ''}
          onValue={(regionSummary) => onPatchData({ regionSummary })}
          placeholder="New state, control, or situation across the region…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('set_object_flag', function SetObjectFlagEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Map">
        <VisualEntityPicker
          value={d.mapId || null}
          options={opts.maps}
          refPrefix="map"
          icon={<Compass className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Map…"
          onChange={(v) => onPatchData({ mapId: v })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Object ID">
          <StoryLinkInput
            value={d.objectId ?? ''}
            onValue={(objectId) => onPatchData({ objectId })}
            placeholder="gate_lever_1"
          />
        </Field>
        <Field label="Flag Key">
          <StoryLinkInput
            value={d.flag ?? 'opened'}
            onValue={(flag) => onPatchData({ flag })}
            placeholder="opened / locked"
          />
        </Field>
      </div>
      <Field label="Value">
        <StoryLinkInput
          value={d.varValue ?? 'true'}
          onValue={(varValue) => onPatchData({ varValue })}
          placeholder="true / false / number / text"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('toggle_map_layer', function ToggleMapLayerEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Map">
        <VisualEntityPicker
          value={d.mapId || null}
          options={opts.maps}
          refPrefix="map"
          icon={<Layers className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Map…"
          onChange={(v) => onPatchData({ mapId: v })}
        />
      </Field>
      <Field label="Layer ID / Name">
        <StoryLinkInput
          value={d.layerId ?? ''}
          onValue={(layerId) => onPatchData({ layerId })}
          placeholder="secret_bridge / hidden_door"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Field label="Visibility">
          <Segmented
            value={d.layerVisible !== false ? 'show' : 'hide'}
            options={[
              { value: 'show', label: 'Show Layer' },
              { value: 'hide', label: 'Hide Layer' }
            ]}
            onChange={(v) => onPatchData({ layerVisible: v === 'show' })}
          />
        </Field>
        <Field label="Collision">
          <Segmented
            value={d.layerSolid === undefined ? 'keep' : d.layerSolid ? 'solid' : 'pass'}
            options={[
              { value: 'keep', label: 'Keep' },
              { value: 'solid', label: 'Solid' },
              { value: 'pass', label: 'Passable' }
            ]}
            onChange={(v) => onPatchData({ layerSolid: v === 'keep' ? undefined : v === 'solid' })}
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('run_trigger_action', function RunTriggerActionEditor({ node, opts, onPatchData }) {
  const d = node.data
  const actions = useKindEntries('trigger_action') ?? []
  const actionOptions = actions.map((a) => ({ value: a.id, label: a.title, group: 'Trigger Actions' }))
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Stored Trigger Action">
        <VisualEntityPicker
          value={d.triggerActionId || null}
          options={actionOptions}
          icon={<Zap className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Trigger Action…"
          onChange={(v) => onPatchData({ triggerActionId: v })}
        />
      </Field>
      <Field label="Target Actor">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('fire_event', function FireEventEditor({ node, opts, onPatchData }) {
  return (
    <Field label="World Meta-Event to Activate">
      <VisualEntityPicker
        value={node.data.eventId || null}
        options={opts.events}
        icon={<Flame className="h-3.5 w-3.5 text-alert" />}
        allowCustom
        placeholder="Pick World Event…"
        onChange={(v) => onPatchData({ eventId: v })}
      />
    </Field>
  )
})

registerNodeInspector('emit_event', function EmitEventEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Signal / Event Name">
        <StoryLinkInput
          value={d.emitEventName ?? ''}
          onValue={(emitEventName) => onPatchData({ emitEventName })}
          placeholder="bridge_collapsed / alarm_sounded"
        />
      </Field>
      <Field label="Payload / Note" hint="optional">
        <StoryLinkInput
          value={d.emitEventPayload ?? ''}
          onValue={(emitEventPayload) => onPatchData({ emitEventPayload })}
          placeholder="Optional detail or {{var}}…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('control_spawner', function ControlSpawnerEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Spawner Action">
        <Segmented
          value={d.spawnerAction ?? 'trigger'}
          options={[
            { value: 'trigger', label: 'Trigger' },
            { value: 'enable', label: 'Enable' },
            { value: 'disable', label: 'Disable' },
            { value: 'reset', label: 'Reset' }
          ]}
          onChange={(spawnerAction) => onPatchData({ spawnerAction })}
        />
      </Field>
      <Field label="Map" hint="optional">
        <VisualEntityPicker
          value={d.mapId || null}
          options={opts.maps}
          refPrefix="map"
          icon={<Compass className="h-3.5 w-3.5 text-dim" />}
          allowCustom
          placeholder="Active Map"
          onChange={(v) => onPatchData({ mapId: v })}
        />
      </Field>
      <Field label="Spawner ID">
        <StoryLinkInput
          value={d.spawnerId ?? ''}
          onValue={(spawnerId) => onPatchData({ spawnerId })}
          placeholder="ambush_spawner_1"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('spawn_entity', function SpawnEntityEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Creature / NPC">
        <VisualEntityPicker
          value={d.monsterId || null}
          options={opts.monsters}
          refPrefix="monster"
          icon={<Skull className="h-3.5 w-3.5 text-alert" />}
          allowCustom
          placeholder="Pick entity…"
          onChange={(v) => onPatchData({ monsterId: v })}
        />
      </Field>
      <div className="grid grid-cols-[1fr_72px] gap-2">
        <Field label="Spawn Place">
          <VisualEntityPicker
            value={d.placeKey || null}
            options={opts.places}
            icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
            allowCustom
            placeholder="Pick Place…"
            onChange={(v) => onPatchData({ placeKey: v })}
          />
        </Field>
        <Field label="Count">
          <SliderNumber
            value={d.count ?? 1}
            min={1}
            max={12}
            onChange={(v) => onPatchData({ count: v })}
            className="w-full"
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('world_mutation', function WorldMutationEditor({ node, opts, onPatchData }) {
  return (
    <WorldMutationListEditor
      mutations={node.data.mutations ?? []}
      options={opts}
      onChange={(mutations) => onPatchData({ mutations })}
    />
  )
})

registerNodeInspector('open_shop', function OpenShopEditor({ node, opts, onPatchData }) {
  const d = node.data
  const stock = (d.shopStock ?? []).filter(Boolean)
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Stock Loot Table" hint="optional">
        <VisualEntityPicker
          value={d.shopTableId || null}
          options={opts.lootTables}
          icon={<Package className="h-3.5 w-3.5 text-ok" />}
          allowCustom
          placeholder="None (use static items below)"
          onChange={(v) => onPatchData({ shopTableId: v })}
        />
      </Field>
      <Field label={`Static Items (${stock.length})`}>
        <VisualMultiItemPicker
          values={stock}
          options={opts.items}
          onChange={(shopStock) => onPatchData({ shopStock })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Buy Price ×">
          <SliderNumber
            value={d.buyRate ?? 1}
            min={0}
            max={4}
            step={0.1}
            openMax
            onChange={(v) => onPatchData({ buyRate: Math.max(0, v) })}
            className="w-full"
          />
        </Field>
        <Field label="Sell Price ×">
          <SliderNumber
            value={d.sellRate ?? 0.5}
            min={0}
            max={2}
            step={0.1}
            openMax
            onChange={(v) => onPatchData({ sellRate: Math.max(0, v) })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="Shopkeeper Intro" hint="optional">
        <StoryMarkdownInput
          compact
          value={d.text ?? ''}
          onValue={(text) => onPatchData({ text })}
          placeholder="What the merchant says when opening the shop…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('open_stage', function OpenStageEditor({ node, worldId, onPatchData }) {
  return (
    <div className="flex flex-col gap-2">
      <Field label="Storyboard to Open on Stage">
        <StoryboardSelect
          worldId={worldId}
          value={node.data.storyboardId || null}
          onChange={(v) => onPatchData({ storyboardId: v ?? '' })}
          placeholder="Pick a Storyboard to play on the illustrated Stage…"
        />
      </Field>
    </div>
  )
})

export { BookOpen, KeyRound, Radio }

registerNodeInspector('run_pieces', function RunPiecesEditor({ node, opts, onPatchData }) {
  return <div className="flex flex-col gap-2">
    <Field label="Target">
      <VisualActorPicker value={node.data.actorRef || null} options={opts.actors} allowMultiParty placeholder="Player" onChange={actorRef => onPatchData({ actorRef: actorRef || undefined })} />
    </Field>
    <Pieces host={Effects.type} value={node.data.pieces ?? []} onChange={pieces => onPatchData({ pieces })} />
  </div>
})

registerNodeInspector('do_verb', function DoVerbEditor({ node, opts, onPatchData }) {
  const { mapId, objectId, verb } = node.data
  const map = useLive(() => mapId ? engine('maps.get', { id: mapId }) : Promise.resolve(null), 'maps.changed', [mapId])
  const objects = map ? mapObjects(map.layers) : []
  const object = objects.find(o => o.id === objectId)
  const verbs = affordancesOf(createComponents(object?.comps))
  return <div className="flex flex-col gap-2">
    <Field label="Map">
      <VisualEntityPicker value={mapId || null} options={opts.maps} refPrefix="map" icon={<Compass />} placeholder="Choose map" onChange={id => onPatchData({ mapId: id, objectId: '', verb: '' })} />
    </Field>
    <Field label="Object">
      <BrowsePick value={objectId ?? null} options={objects.map(o => ({ value: o.id, label: o.name, group: 'Objects' }))} placeholder="Choose object" onChange={id => onPatchData({ objectId: id ?? '', verb: '' })} />
    </Field>
    <Field label="Action">
      <BrowsePick value={verb ?? null} options={verbs.map(({ verb: v }) => ({ value: v.key ?? v.id, label: verbLabel(v, object?.name ?? ''), group: 'Actions' }))} placeholder="Choose action" onChange={id => onPatchData({ verb: id ?? '' })} />
    </Field>
  </div>
})
