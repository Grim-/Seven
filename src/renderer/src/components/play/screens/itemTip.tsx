import type { Ability, Buff, Item, Trait } from '@shared/game/components'
import type { Catalog } from '@shared/game/core'
import { Eyebrow } from '../../ui'
import { GameArtTile, RowList } from '../../../game/ui'
import { gameTime } from '../../game/character/panels/time'
import { abilityMeta, buffMeta, itemMeta, traitMeta } from './gameMeta'

export const itemName = (item: Item, catalog?: Catalog | null) => itemMeta(item, catalog).label

export function itemRows(item: Item) {
  return [...item.comps.flatMap((c) => c.tooltipRows()), ...item.tooltipRows()]
}

export function ItemBody({
  item,
  worn,
  catalog,
  showDescription = true
}: {
  item: Item
  worn?: Item[]
  catalog?: Catalog | null
  showDescription?: boolean
}) {
  const meta = itemMeta(item, catalog)
  return (
    <span className="flex min-w-56 max-w-xs flex-col gap-2">
      {showDescription && meta.description && (
        <span className="border-l-2 border-accent/50 pl-2 font-ui text-[11.5px] leading-relaxed text-dim">
          {meta.description}
        </span>
      )}
      <RowList rows={itemRows(item)} />
      {item.count > 1 && <span className="font-ui text-[11px] text-dim">{item.count} in this stack</span>}
      {worn?.map((w) => (
        <span key={w.uid} className="flex flex-col gap-1 border-t border-line/40 pt-2">
          <Eyebrow className="text-faint">Worn now: {itemName(w, catalog)}</Eyebrow>
          <RowList rows={itemRows(w)} className="opacity-80" />
        </span>
      ))}
    </span>
  )
}

export function itemTip(item: Item, worn?: Item[], catalog?: Catalog | null) {
  const meta = itemMeta(item, catalog)
  return {
    title: meta.label,
    body: (
      <span className="flex min-w-56 max-w-xs flex-col gap-2">
        {meta.image && (
          <span className="flex items-center gap-2.5">
            <GameArtTile image={meta.image} label={meta.label} category="item" size="sm" count={item.count} />
            {meta.description && (
              <span className="flex-1 font-ui text-[11.5px] leading-relaxed text-dim">{meta.description}</span>
            )}
          </span>
        )}
        <ItemBody item={item} worn={worn} catalog={catalog} showDescription={!meta.image} />
      </span>
    )
  }
}

export function abilityTip(ability: Ability, catalog?: Catalog | null) {
  const meta = abilityMeta(ability, catalog)
  const reach = ability.reach()
  const action = String(ability.params.action || 'action')
  const cost = Object.entries(ability.cost)
    .map(([stat, n]) => `${n} ${catalog?.stat(stat)?.label ?? stat}`)
    .join(', ')
  const rows = ability.comps.flatMap((c) => c.tooltipRows())
  const damageRow = rows.find((r) => r.label.toLowerCase() === 'damage')

  return {
    title: meta.label,
    body: (
      <span className="flex min-w-56 max-w-xs flex-col gap-2">
        <span className="flex items-start gap-2.5">
          <GameArtTile
            image={meta.image}
            label={meta.label}
            category="ability"
            damageType={damageRow?.value}
            size="sm"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-label text-[9.5px] font-bold caps text-accent">
              {action} · {reach === 0 ? 'Self' : `${reach} ft`}
            </span>
            <span className="font-ui text-[11px] text-dim">{cost || 'Free'}</span>
          </span>
        </span>
        {meta.description && (
          <span className="border-l-2 border-accent/50 pl-2 font-ui text-[11.5px] leading-relaxed text-dim">
            {meta.description}
          </span>
        )}
        {rows.length > 0 && <RowList rows={rows} />}
      </span>
    )
  }
}

export function buffTip(buff: Buff, catalog?: Catalog | null) {
  const meta = buffMeta(buff, catalog)
  const rows = [...buff.comps.flatMap((c) => c.tooltipRows()), ...buff.tooltipRows()]
  return {
    title: meta.label,
    body: (
      <span className="flex min-w-56 max-w-xs flex-col gap-2">
        <span className="flex items-center gap-2.5">
          <GameArtTile image={meta.image} label={meta.label} category="buff" size="sm" count={buff.stacks} />
          <span className="flex flex-col">
            <span className="font-ui text-[11px] text-dim">
              {buff.remaining === Infinity ? 'Active until removed' : `${gameTime(buff.remaining)} remaining`}
            </span>
            {buff.stacks > 1 && <span className="font-data text-[10.5px] text-accent">×{buff.stacks} stacks</span>}
          </span>
        </span>
        {meta.description && (
          <span className="border-l-2 border-accent/50 pl-2 font-ui text-[11.5px] leading-relaxed text-dim">
            {meta.description}
          </span>
        )}
        {rows.length > 0 && <RowList rows={rows} />}
      </span>
    )
  }
}

export function traitTip(trait: Trait, catalog?: Catalog | null) {
  const meta = traitMeta(trait, catalog)
  const rows = [...trait.comps.flatMap((c) => c.tooltipRows()), ...trait.tooltipRows()]
  return {
    title: meta.label,
    body: (
      <span className="flex min-w-56 max-w-xs flex-col gap-2">
        {meta.description && (
          <span className="border-l-2 border-tint-purple/50 pl-2 font-ui text-[11.5px] leading-relaxed text-dim">
            {meta.description}
          </span>
        )}
        {rows.length > 0 && <RowList rows={rows} />}
      </span>
    )
  }
}
