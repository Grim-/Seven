import type { StoryNodeData } from '@shared/game/storyboards'
import { BrowsePick, SliderNumber } from '../../../ui'
import { WorldMutationListEditor } from '../../StoryNodeMutationEditor'
import { LinkInlineEdit } from '../../../data/LinkInlineEdit'
import { MarkdownEditor } from '../../../data/MarkdownEditor'
import { FormulaEdit } from '../../../game/effects/tokens/FormulaToken'
import type { ParamSpec } from '@shared/game/core/params'
import { registerNodeInspector } from '../registry'
import { Field, REST_OPTIONS, TXT } from '../shared'

// ── HEADLESS TRIGGER EFFECT LEAFS ──

const DAMAGE_SPEC: ParamSpec = { kind: 'formula', default: '10', description: 'Damage dealt to the triggering actor.' }
const HEAL_SPEC: ParamSpec = { kind: 'formula', default: '25', description: 'Health restored to the triggering actor.' }

registerNodeInspector('trigger_damage', function TriggerDamageEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[100px_1fr] gap-1.5">
      <Field label="Damage">
        <FormulaEdit
          spec={DAMAGE_SPEC}
          value={d.damageAmount ?? '10'}
          onChange={(v) => onPatchData({ damageAmount: typeof v === 'string' ? v : String(v ?? '') })}
        />
      </Field>
      <Field label="Damage Type">
        <BrowsePick
          value={d.damageType || 'piercing'}
          options={opts.damageTypes}
          allowCustom
          placeholder="piercing"
          onChange={(v) => onPatchData({ damageType: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('trigger_heal', function TriggerHealEditor({ node, onPatchData }) {
  return (
    <Field label="Heal Amount / Dice">
      <FormulaEdit
        spec={HEAL_SPEC}
        value={node.data.healAmount ?? '25'}
        onChange={(v) => onPatchData({ healAmount: typeof v === 'string' ? v : String(v ?? '') })}
      />
    </Field>
  )
})

registerNodeInspector('trigger_buff', function TriggerBuffEditor({ node, opts, onPatchData }) {
  return (
    <Field label="Catalog Buff">
      <BrowsePick
        value={node.data.buffId || null}
        options={opts.buffs}
        allowCustom
        placeholder="Pick Buff…"
        onChange={(v) => onPatchData({ buffId: v ?? '' })}
      />
    </Field>
  )
})

registerNodeInspector('trigger_loot', function TriggerLootEditor({ node, opts, onPatchData }) {
  return (
    <Field label="Loot Table">
      <BrowsePick
        value={node.data.lootTableId || null}
        options={opts.lootTables}
        allowCustom
        placeholder="Pick Loot Table…"
        onChange={(v) => onPatchData({ lootTableId: v ?? '' })}
      />
    </Field>
  )
})

registerNodeInspector('trigger_combat', function TriggerCombatEditor({ node, opts, onPatchData }) {
  return (
    <Field label="Enemy / Creature" hint="blank = nearby">
      <BrowsePick
        value={node.data.monsterId || null}
        options={opts.monsters}
        allowCustom
        placeholder="Nearby hostile"
        onChange={(v) => onPatchData({ monsterId: v ?? '' })}
      />
    </Field>
  )
})

// ── WORLD / META-EVENT LEAFS ──

registerNodeInspector('move_actor', function MoveActorEditor({ node, opts, onPatchData }) {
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
      <Field label="Destination Place">
        <BrowsePick
          value={d.placeKey || null}
          options={opts.places}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onPatchData({ placeKey: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('dialogue', function DialogueEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Speaker NPC">
        <BrowsePick
          value={d.speakerRef || null}
          options={opts.npcs}
          allowCustom
          placeholder="Pick NPC or Sheet…"
          onChange={(v) => onPatchData({ speakerRef: v ?? '' })}
        />
      </Field>
      <Field label="Opening Line" hint="optional">
        <MarkdownEditor
          compact
          value={d.openingLine ?? ''}
          onValue={(openingLine) => onPatchData({ openingLine })}
          placeholder="First line spoken…"
          className={`${TXT} font-serif`}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('meta_event', function MetaEventEditor({ node, opts, onPatchData }) {
  return (
    <Field label="World Event">
      <BrowsePick
        value={node.data.eventId || null}
        options={opts.events}
        allowCustom
        placeholder="Pick World Event…"
        onChange={(v) => onPatchData({ eventId: v ?? '' })}
      />
    </Field>
  )
})

registerNodeInspector('travel_map', function TravelMapEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Target Place">
          <BrowsePick
            value={d.placeKey || null}
            options={opts.places}
            allowCustom
            placeholder="Pick Place…"
            onChange={(v) => onPatchData({ placeKey: v ?? '' })}
          />
        </Field>
        <Field label="Target Map" hint="optional">
          <BrowsePick
            value={d.mapId || null}
            options={opts.maps}
            allowCustom
            placeholder="Current Map"
            onChange={(v) => onPatchData({ mapId: v ?? '' })}
          />
        </Field>
      </div>
      <Field label="Travel Time (minutes)">
        <SliderNumber
          value={d.travelMinutes ?? 0}
          min={0}
          max={240}
          openMax
          onChange={(v) => onPatchData({ travelMinutes: Math.max(0, v) })}
          className="w-full"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('advance_clock', function AdvanceClockEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[1fr_92px] gap-1.5">
      <Field label="Rest Mode">
        <BrowsePick
          value={d.restKind ?? 'none'}
          options={REST_OPTIONS}
          placeholder="Mode"
          clearable={false}
          onChange={(v) => v && onPatchData({ restKind: v as StoryNodeData['restKind'] })}
        />
      </Field>
      {(d.restKind ?? 'none') === 'none' && (
        <Field label="Minutes">
          <SliderNumber
            value={d.clockAdvanceMinutes ?? 60}
            min={1}
            max={480}
            openMax
            onChange={(v) => onPatchData({ clockAdvanceMinutes: Math.max(1, v) })}
            className="w-full"
          />
        </Field>
      )}
    </div>
  )
})

registerNodeInspector('grant_reward', function GrantRewardEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_56px] gap-1.5">
        <Field label="Catalog Item" hint="optional">
          <BrowsePick
            value={d.itemId || null}
            options={opts.items}
            allowCustom
            placeholder="None"
            onChange={(v) => onPatchData({ itemId: v ?? '' })}
          />
        </Field>
        <Field label="Qty">
          <SliderNumber
            value={d.quantity ?? 1}
            min={1}
            max={20}
            openMax
            onChange={(v) => onPatchData({ quantity: v })}
            className="w-full"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Gold">
          <SliderNumber
            value={d.gold ?? 0}
            min={0}
            max={500}
            openMax
            onChange={(v) => onPatchData({ gold: v })}
            className="w-full"
          />
        </Field>
        <Field label="XP">
          <SliderNumber
            value={d.xp ?? 0}
            min={0}
            max={1000}
            openMax
            onChange={(v) => onPatchData({ xp: v })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="Banner Note">
        <LinkInlineEdit
          value={d.reason ?? ''}
          onSave={(reason) => onPatchData({ reason })}
          placeholder="Reward toast message…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('faction_shift', function FactionShiftEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_76px] gap-1.5">
        <Field label="Faction">
          <BrowsePick
            value={d.factionId || null}
            options={opts.factions}
            allowCustom
            placeholder="Pick Faction…"
            onChange={(v) => onPatchData({ factionId: v ?? '' })}
          />
        </Field>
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
      <Field label="Board Notice" hint="optional">
        <MarkdownEditor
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

registerNodeInspector('unlock_knowledge', function UnlockKnowledgeEditor({ node, opts, onPatchData }) {
  const d = node.data
  const knownKeys = opts.flags
    .filter((o) => o.value.startsWith('knowledge_'))
    .map((o) => ({ value: o.value.slice('knowledge_'.length), label: o.value.slice('knowledge_'.length), group: 'Unlocked Lore' }))
  return (
    <div className="flex flex-col gap-2">
      <Field label="Knowledge / Lore Key">
        <BrowsePick
          value={d.knowledgeKey || null}
          options={knownKeys}
          allowCustom
          placeholder="lore_key"
          onChange={(v) => onPatchData({ knowledgeKey: v ?? '' })}
        />
      </Field>
      <Field label="Codex Toast">
        <MarkdownEditor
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

registerNodeInspector('spawn_entity', function SpawnEntityEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_56px] gap-1.5">
        <Field label="Creature / NPC">
          <BrowsePick
            value={d.monsterId || null}
            options={opts.monsters}
            allowCustom
            placeholder="Pick entity…"
            onChange={(v) => onPatchData({ monsterId: v ?? '' })}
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
      <Field label="Spawn Place">
        <BrowsePick
          value={d.placeKey || null}
          options={opts.places}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onPatchData({ placeKey: v ?? '' })}
        />
      </Field>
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