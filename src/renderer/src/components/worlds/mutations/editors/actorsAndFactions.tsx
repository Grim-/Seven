import { MapPin, Shield } from 'lucide-react'
import { AUTHORITY_POWERS, type FactionAuthorityPower, type FactionAuthorityRank } from '@shared/game/components'
import type { WorldMutation } from '@shared/game/mutations'
import { Segmented, SliderNumber } from '../../../ui'
import { VisualActorPicker, VisualChipPicker, VisualEntityPicker, VisualItemPicker } from '../../inspector/pickers'
import { StoryLinkInput } from '../../inspector/StoryLinkInput'
import { registerMutationEditor } from '../registry'
import { MutField, RANK_OPTS, STANCE_OPTS } from '../shared'

registerMutationEditor({
  kind: 'move_npc',
  createDefault: () => ({ kind: 'move_npc', npcId: '', placeKey: '' }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Character / NPC">
        <VisualActorPicker
          value={mut.npcId || null}
          options={options.npcs}
          placeholder="Pick NPC…"
          onChange={(v) => onChange({ ...mut, npcId: v })}
        />
      </MutField>
      <MutField label="Destination Place">
        <VisualEntityPicker
          value={mut.placeKey || null}
          options={options.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onChange({ ...mut, placeKey: v })}
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'set_npc_dead',
  createDefault: () => ({ kind: 'set_npc_dead', npcId: '', dead: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Character / NPC">
        <VisualActorPicker
          value={mut.npcId || null}
          options={options.npcs}
          placeholder="Pick NPC…"
          onChange={(v) => onChange({ ...mut, npcId: v })}
        />
      </MutField>
      <Segmented
        value={mut.dead ? 'dead' : 'alive'}
        options={[
          { value: 'dead', label: 'Fallen / Dead' },
          { value: 'alive', label: 'Alive' }
        ]}
        onChange={(v) => onChange({ ...mut, dead: v === 'dead' })}
      />
    </div>
  )
})

registerMutationEditor({
  kind: 'shift_faction',
  createDefault: () => ({ kind: 'shift_faction', factionId: '', powerDelta: 5 }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Faction">
        <VisualEntityPicker
          value={mut.factionId || null}
          options={options.factions}
          icon={<Shield className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Faction…"
          onChange={(v) => onChange({ ...mut, factionId: v })}
        />
      </MutField>
      <div className="w-28">
        <MutField label="± Power">
          <SliderNumber
            value={mut.powerDelta ?? 0}
            min={-50}
            max={50}
            onChange={(v) => onChange({ ...mut, powerDelta: v })}
            className="w-full"
          />
        </MutField>
      </div>
      <MutField label="Toward Faction (optional)">
        <VisualEntityPicker
          value={mut.targetFactionId || null}
          options={options.factions}
          icon={<Shield className="h-3.5 w-3.5 text-dim" />}
          allowCustom
          placeholder="Optional…"
          onChange={(v) => onChange({ ...mut, targetFactionId: v || undefined })}
        />
      </MutField>
      <MutField label="New Stance">
        <VisualChipPicker
          value={mut.stance ?? null}
          options={STANCE_OPTS}
          placeholder="Unchanged"
          onChange={(v) =>
            onChange({
              ...mut,
              stance: (v || undefined) as Extract<WorldMutation, { kind: 'shift_faction' }>['stance']
            })
          }
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'grant_faction_authority',
  createDefault: () => ({
    kind: 'grant_faction_authority',
    factionId: '',
    title: 'Officer',
    rank: 'officer',
    powers: ['decrees']
  }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Faction">
        <VisualEntityPicker
          value={mut.factionId || null}
          options={options.factions}
          icon={<Shield className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Faction…"
          onChange={(v) => onChange({ ...mut, factionId: v })}
        />
      </MutField>
      <MutField label="Rank">
        <VisualChipPicker
          value={mut.rank}
          options={RANK_OPTS}
          clearable={false}
          onChange={(v) => v && onChange({ ...mut, rank: v as FactionAuthorityRank })}
        />
      </MutField>
      <MutField label="Title">
        <StoryLinkInput
          value={mut.title}
          onValue={(title) => onChange({ ...mut, title })}
          placeholder="Commander / Steward"
        />
      </MutField>
      <div className="flex flex-wrap gap-1">
        {AUTHORITY_POWERS.map((pw) => {
          const has = (mut.powers ?? []).includes(pw)
          return (
            <button
              key={pw}
              type="button"
              onClick={() => {
                const cur = mut.powers ?? []
                const next: FactionAuthorityPower[] = has ? cur.filter((p) => p !== pw) : [...cur, pw]
                onChange({ ...mut, powers: next })
              }}
              className={`border px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer ${
                has ? 'border-ok/60 bg-ok/15 text-ok' : 'border-line/40 tone-panel-50 text-dim hover:text-ink'
              }`}
            >
              {pw}
            </button>
          )
        })}
      </div>
    </div>
  )
})

registerMutationEditor({
  kind: 'revoke_faction_authority',
  createDefault: () => ({ kind: 'revoke_faction_authority', factionId: '' }),
  Component: ({ mut, options, onChange }) => (
    <MutField label="Faction">
      <VisualEntityPicker
        value={mut.factionId || null}
        options={options.factions}
        icon={<Shield className="h-3.5 w-3.5 text-alert" />}
        allowCustom
        placeholder="Pick Faction…"
        onChange={(v) => onChange({ ...mut, factionId: v })}
      />
    </MutField>
  )
})

registerMutationEditor({
  kind: 'grant_item',
  createDefault: () => ({ kind: 'grant_item', itemId: '', quantity: 1, gold: 0 }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Item">
        <VisualItemPicker
          value={mut.itemId || null}
          options={options.items}
          placeholder="Pick Item…"
          onChange={(v) => onChange({ ...mut, itemId: v })}
        />
      </MutField>
      <div className="grid grid-cols-2 gap-1.5">
        <MutField label="Qty">
          <SliderNumber
            value={mut.quantity ?? 1}
            min={1}
            max={20}
            openMax
            onChange={(v) => onChange({ ...mut, quantity: Math.max(1, v) })}
            className="w-full"
          />
        </MutField>
        <MutField label="Gold">
          <SliderNumber
            value={mut.gold ?? 0}
            min={0}
            max={500}
            openMax
            onChange={(v) => onChange({ ...mut, gold: v })}
            className="w-full"
          />
        </MutField>
      </div>
    </div>
  )
})

registerMutationEditor({
  kind: 'award_xp',
  createDefault: () => ({ kind: 'award_xp', amount: 100, reason: 'Story milestone' }),
  Component: ({ mut, onChange }) => (
    <div className="grid grid-cols-[84px_1fr] gap-1.5">
      <MutField label="XP">
        <SliderNumber
          value={mut.amount}
          min={1}
          max={2000}
          openMax
          onChange={(v) => onChange({ ...mut, amount: Math.max(1, v) })}
          className="w-full"
        />
      </MutField>
      <MutField label="Reason">
        <StoryLinkInput
          value={mut.reason ?? ''}
          onValue={(reason) => onChange({ ...mut, reason })}
          placeholder="Story milestone"
        />
      </MutField>
    </div>
  )
})
