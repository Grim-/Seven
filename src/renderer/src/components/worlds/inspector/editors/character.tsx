import { Compass, MapPin, Shield } from 'lucide-react'
import { BUFF_TEMPLATES } from '@shared/game/defs'
import { storyActorDisplayLabel } from '@shared/game/storyboards'
import { Segmented, SliderNumber } from '../../../ui'
import {
  VisualActorPicker,
  VisualChipPicker,
  VisualEntityPicker,
  VisualItemPicker
} from '../pickers'
import { registerNodeCard, type NodeCardBodyProps } from '../cardRegistry'
import { registerNodeInspector } from '../registry'
import { Field } from '../shared'
import { StoryLinkInput } from '../StoryLinkInput'

/** ` → <actor>` after a card line, when the node names its target. */
function actorSuffix(actorRef: string | undefined): string {
  return actorRef ? ` → ${storyActorDisplayLabel(actorRef)}` : ''
}

function TriggerDamageCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[11px] text-alert">Deal {d.damageAmount || '10'} {d.damageType || 'damage'}{actorSuffix(d.actorRef)}</div>
}

function TriggerHealCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[11px] text-ok">Heal {d.healAmount || '25'} HP{actorSuffix(d.actorRef)}</div>
}

function TriggerBuffCardBody({ node: { data: d } }: NodeCardBodyProps) {
  return <div className="font-data text-[10.5px] text-accent">Apply buff: {d.buffId || '(unset)'}{actorSuffix(d.actorRef)}</div>
}

registerNodeCard('trigger_damage', { Body: TriggerDamageCardBody })
registerNodeCard('trigger_heal', { Body: TriggerHealCardBody })
registerNodeCard('trigger_buff', { Body: TriggerBuffCardBody })

registerNodeInspector('trigger_damage', function TriggerDamageEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player / Party / Character…"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Damage Formula">
          <StoryLinkInput
            value={d.damageAmount ?? '10'}
            onValue={(damageAmount) => onPatchData({ damageAmount })}
            placeholder="10 or 2d6+3"
          />
        </Field>
        <Field label="Damage Type">
          <VisualChipPicker
            value={d.damageType || 'piercing'}
            options={opts.damageTypes}
            allowCustom
            clearable={false}
            placeholder="piercing"
            onChange={(v) => onPatchData({ damageType: v || 'piercing' })}
          />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('trigger_heal', function TriggerHealEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player / Party / Character…"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <Field label="Heal Formula">
        <StoryLinkInput
          value={d.healAmount ?? '25'}
          onValue={(healAmount) => onPatchData({ healAmount })}
          placeholder="25 or 2d8+4"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('trigger_buff', function TriggerBuffEditor({ node, opts, onPatchData }) {
  const d = node.data
  const action = d.buffAction ?? 'apply'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player / Party / Character…"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <Field label="Buff Action">
        <Segmented
          value={action}
          options={[
            { value: 'apply', label: 'Apply' },
            { value: 'remove', label: 'Remove' },
            { value: 'remove_stacks', label: '− Stacks' },
            { value: 'extend', label: '± Time' }
          ]}
          onChange={(buffAction) => onPatchData({ buffAction })}
        />
      </Field>
      <Field label="Catalog Buff / Status">
        <VisualEntityPicker
          value={d.buffId || null}
          options={opts.buffs}
          refPrefix={BUFF_TEMPLATES}
          icon={<Shield className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Buff…"
          onChange={(v) => onPatchData({ buffId: v })}
        />
      </Field>
      {action === 'remove_stacks' && (
        <div className="w-28">
          <Field label="Stacks to Strip">
            <SliderNumber
              value={d.buffStacks ?? 1}
              min={1}
              max={20}
              openMax
              onChange={(v) => onPatchData({ buffStacks: Math.max(1, v) })}
              className="w-full"
            />
          </Field>
        </div>
      )}
      {action === 'extend' && (
        <div className="w-28">
          <Field label="± Rounds">
            <SliderNumber
              value={d.buffRounds ?? 2}
              min={-20}
              max={20}
              onChange={(v) => onPatchData({ buffRounds: v })}
              className="w-full"
            />
          </Field>
        </div>
      )}
    </div>
  )
})

registerNodeInspector('char_stat', function CharStatEditor({ node, opts, onPatchData }) {
  const d = node.data
  const mode = d.statAction ?? 'modify'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player / Party / Character…"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <Field label="Operation">
        <Segmented
          value={mode}
          options={[
            { value: 'modify', label: 'Adjust Stat / Pool' },
            { value: 'refill', label: 'Refill Resource Pool' }
          ]}
          onChange={(statAction) => onPatchData({ statAction })}
        />
      </Field>
      <Field label="Stat / Resource">
        <VisualChipPicker
          value={d.statKey || null}
          options={opts.stats}
          allowCustom
          placeholder="Pick stat or resource…"
          onChange={(v) => onPatchData({ statKey: v })}
        />
      </Field>
      {mode === 'modify' && (
        <Field label="Delta / Formula" hint="e.g. +2, -1, 1d4">
          <StoryLinkInput
            value={d.statDelta ?? '+1'}
            onValue={(statDelta) => onPatchData({ statDelta })}
            placeholder="+1 or -2"
          />
        </Field>
      )}
    </div>
  )
})

registerNodeInspector('char_inventory', function CharInventoryEditor({ node, opts, onPatchData }) {
  const d = node.data
  const mode = d.inventoryAction ?? 'give'
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player / Party / Character…"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <Field label="Action">
        <Segmented
          value={mode}
          options={[
            { value: 'give', label: 'Give Item / Gold' },
            { value: 'take', label: 'Take Item / Gold' }
          ]}
          onChange={(inventoryAction) => onPatchData({ inventoryAction })}
        />
      </Field>
      <Field label="Catalog Item" hint="optional">
        <VisualItemPicker
          value={d.itemId || null}
          options={opts.items}
          placeholder="Pick Item (or gold only)…"
          onChange={(v) => onPatchData({ itemId: v })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Quantity">
          <SliderNumber
            value={d.quantity ?? 1}
            min={1}
            max={50}
            openMax
            onChange={(v) => onPatchData({ quantity: Math.max(1, v) })}
            className="w-full"
          />
        </Field>
        <Field label="Gold">
          <SliderNumber
            value={d.gold ?? 0}
            min={0}
            max={1000}
            openMax
            onChange={(v) => onPatchData({ gold: Math.max(0, v) })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="Note" hint="optional">
        <StoryLinkInput
          value={d.reason ?? ''}
          onValue={(reason) => onPatchData({ reason })}
          placeholder="Reason shown in Chronicle…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('char_xp', function CharXpEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Recipient Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@party:all'}
          options={opts.actors}
          allowMultiParty
          placeholder="Entire Party"
          onChange={(v) => onPatchData({ actorRef: v || '@party:all' })}
        />
      </Field>
      <div className="w-32">
        <Field label="XP Amount">
          <SliderNumber
            value={d.xp ?? 100}
            min={1}
            max={2000}
            step={25}
            openMax
            onChange={(v) => onPatchData({ xp: Math.max(1, v) })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="Milestone Reason" hint="optional">
        <StoryLinkInput
          value={d.reason ?? ''}
          onValue={(reason) => onPatchData({ reason })}
          placeholder="Solved the riddle of the drowned tower…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('grant_reward', function GrantRewardEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Recipient Character(s)">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          allowMultiParty
          placeholder="Player"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <Field label="Catalog Item" hint="optional">
        <VisualItemPicker
          value={d.itemId || null}
          options={opts.items}
          placeholder="None"
          onChange={(v) => onPatchData({ itemId: v })}
        />
      </Field>
      <div className="grid grid-cols-3 gap-1.5">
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
        <StoryLinkInput
          value={d.reason ?? ''}
          onValue={(reason) => onPatchData({ reason })}
          placeholder="Reward toast message…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('char_mortality', function CharMortalityEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Character / NPC">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          allowMultiParty
          placeholder="Pick Character or NPC…"
          onChange={(v) => onPatchData({ actorRef: v })}
        />
      </Field>
      <Field label="Mortality Action">
        <Segmented
          value={d.mortalityAction ?? 'revive'}
          options={[
            { value: 'revive', label: 'Revive' },
            { value: 'kill', label: 'Kill' },
            { value: 'mark_dead', label: 'Mark NPC Fallen' },
            { value: 'mark_alive', label: 'Restore NPC' }
          ]}
          onChange={(mortalityAction) => onPatchData({ mortalityAction })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('char_party', function CharPartyEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Party Action">
        <Segmented
          value={d.partyAction ?? 'recruit'}
          options={[
            { value: 'recruit', label: 'Recruit to Party' },
            { value: 'dismiss', label: 'Dismiss from Party' }
          ]}
          onChange={(partyAction) => onPatchData({ partyAction })}
        />
      </Field>
      <Field label="Character">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          placeholder="Pick Character Sheet or {{var}}…"
          onChange={(v) => onPatchData({ actorRef: v })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('move_actor', function MoveActorEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Character / NPC to Move">
        <VisualActorPicker
          value={d.actorRef || null}
          options={opts.actors}
          allowMultiParty
          placeholder="Pick Player, Party, or NPC…"
          onChange={(v) => onPatchData({ actorRef: v })}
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
    </div>
  )
})

registerNodeInspector('char_save_roll', function CharSaveRollEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Saving Character">
        <VisualActorPicker
          value={d.actorRef || '@player'}
          options={opts.actors}
          placeholder="Player"
          onChange={(v) => onPatchData({ actorRef: v || '@player' })}
        />
      </Field>
      <div className="grid grid-cols-[1fr_72px] gap-2">
        <Field label="Save / Check">
          <VisualChipPicker
            value={d.checkId || 'dexterity'}
            options={opts.checks}
            allowCustom
            placeholder="dexterity"
            onChange={(v) => onPatchData({ checkId: v })}
          />
        </Field>
        <Field label="DC">
          <SliderNumber
            value={d.dc ?? 13}
            min={1}
            max={40}
            onChange={(v) => onPatchData({ dc: v })}
            className="w-full"
          />
        </Field>
      </div>
      <Field label="On Saved Note" hint="optional">
        <StoryLinkInput
          value={d.passNote ?? ''}
          onValue={(passNote) => onPatchData({ passNote: passNote || undefined })}
          placeholder="Dodged the collapsing stones…"
        />
      </Field>
      <Field label="On Failed Note" hint="optional">
        <StoryLinkInput
          value={d.failNote ?? ''}
          onValue={(failNote) => onPatchData({ failNote: failNote || undefined })}
          placeholder="Caught in the blast…"
        />
      </Field>
    </div>
  )
})
