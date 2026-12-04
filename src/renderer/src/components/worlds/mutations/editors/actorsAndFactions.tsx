import { AUTHORITY_POWERS, type FactionAuthorityPower, type FactionAuthorityRank } from '@shared/game/components'
import type { WorldMutation } from '@shared/game/mutations'
import { BrowsePick } from '../../../ui'
import { registerMutationEditor } from '../registry'
import { COMPACT_INPUT, MutField, RANK_OPTS, STANCE_OPTS } from '../shared'

registerMutationEditor({
  kind: 'move_npc',
  createDefault: () => ({ kind: 'move_npc', npcId: '', placeKey: '' }),
  Component: ({ mut, options, onChange }) => (
    <div className="grid grid-cols-2 gap-1.5">
      <MutField label="NPC">
        <BrowsePick
          value={mut.npcId || null}
          options={options.npcs}
          allowCustom
          placeholder="Pick NPC…"
          onChange={(v) => onChange({ ...mut, npcId: v ?? '' })}
        />
      </MutField>
      <MutField label="Destination Place">
        <BrowsePick
          value={mut.placeKey || null}
          options={options.places}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onChange({ ...mut, placeKey: v ?? '' })}
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'set_npc_dead',
  createDefault: () => ({ kind: 'set_npc_dead', npcId: '', dead: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="grid grid-cols-[1fr_auto] items-end gap-1.5">
      <MutField label="NPC">
        <BrowsePick
          value={mut.npcId || null}
          options={options.npcs}
          allowCustom
          placeholder="Pick NPC…"
          onChange={(v) => onChange({ ...mut, npcId: v ?? '' })}
        />
      </MutField>
      <button
        type="button"
        onClick={() => onChange({ ...mut, dead: !mut.dead })}
        className={`h-7 border px-2 text-[10.5px] font-semibold cursor-pointer ${
          mut.dead ? 'border-alert/60 bg-alert/15 text-alert' : 'border-ok/60 bg-ok/15 text-ok'
        }`}
      >
        {mut.dead ? 'Dead' : 'Alive'}
      </button>
    </div>
  )
})

registerMutationEditor({
  kind: 'shift_faction',
  createDefault: () => ({ kind: 'shift_faction', factionId: '', powerDelta: 5 }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[1fr_76px] gap-1.5">
        <MutField label="Faction">
          <BrowsePick
            value={mut.factionId || null}
            options={options.factions}
            allowCustom
            placeholder="Pick Faction…"
            onChange={(v) => onChange({ ...mut, factionId: v ?? '' })}
          />
        </MutField>
        <MutField label="± Power">
          <input
            type="number"
            value={mut.powerDelta ?? 0}
            onChange={(e) => onChange({ ...mut, powerDelta: Number(e.target.value) || 0 })}
            className={`${COMPACT_INPUT} text-right font-data`}
          />
        </MutField>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <MutField label="Toward Faction">
          <BrowsePick
            value={mut.targetFactionId || null}
            options={options.factions}
            allowCustom
            placeholder="Optional…"
            onChange={(v) => onChange({ ...mut, targetFactionId: v || undefined })}
          />
        </MutField>
        <MutField label="New Stance">
          <BrowsePick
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
      <div className="grid grid-cols-2 gap-1.5">
        <MutField label="Faction">
          <BrowsePick
            value={mut.factionId || null}
            options={options.factions}
            allowCustom
            placeholder="Pick Faction…"
            onChange={(v) => onChange({ ...mut, factionId: v ?? '' })}
          />
        </MutField>
        <MutField label="Rank">
          <BrowsePick
            value={mut.rank}
            options={RANK_OPTS}
            placeholder="Rank"
            clearable={false}
            onChange={(v) => v && onChange({ ...mut, rank: v as FactionAuthorityRank })}
          />
        </MutField>
      </div>
      <MutField label="Title">
        <input
          value={mut.title}
          onChange={(e) => onChange({ ...mut, title: e.target.value })}
          placeholder="Commander / Steward"
          className={COMPACT_INPUT}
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
      <BrowsePick
        value={mut.factionId || null}
        options={options.factions}
        allowCustom
        placeholder="Pick Faction…"
        onChange={(v) => onChange({ ...mut, factionId: v ?? '' })}
      />
    </MutField>
  )
})

registerMutationEditor({
  kind: 'grant_item',
  createDefault: () => ({ kind: 'grant_item', itemId: '', quantity: 1, gold: 0 }),
  Component: ({ mut, options, onChange }) => (
    <div className="grid grid-cols-[1fr_56px_68px] gap-1.5">
      <MutField label="Item">
        <BrowsePick
          value={mut.itemId || null}
          options={options.items}
          allowCustom
          placeholder="Item…"
          onChange={(v) => onChange({ ...mut, itemId: v ?? '' })}
        />
      </MutField>
      <MutField label="Qty">
        <input
          type="number"
          min={1}
          value={mut.quantity ?? 1}
          onChange={(e) => onChange({ ...mut, quantity: Math.max(1, Number(e.target.value) || 1) })}
          className={`${COMPACT_INPUT} text-right font-data`}
        />
      </MutField>
      <MutField label="Gold">
        <input
          type="number"
          value={mut.gold ?? 0}
          onChange={(e) => onChange({ ...mut, gold: Number(e.target.value) || 0 })}
          className={`${COMPACT_INPUT} text-right font-data`}
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'award_xp',
  createDefault: () => ({ kind: 'award_xp', amount: 100, reason: 'Story milestone' }),
  Component: ({ mut, onChange }) => (
    <div className="grid grid-cols-[84px_1fr] gap-1.5">
      <MutField label="XP">
        <input
          type="number"
          min={1}
          value={mut.amount}
          onChange={(e) => onChange({ ...mut, amount: Math.max(1, Number(e.target.value) || 1) })}
          className={`${COMPACT_INPUT} text-right font-data`}
        />
      </MutField>
      <MutField label="Reason">
        <input
          value={mut.reason ?? ''}
          onChange={(e) => onChange({ ...mut, reason: e.target.value })}
          placeholder="Story milestone"
          className={COMPACT_INPUT}
        />
      </MutField>
    </div>
  )
})
