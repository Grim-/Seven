import { thingRefOf } from '@shared/effects'
import { Inventory } from '@shared/game/components'
import { ITEM_TEMPLATES } from '@shared/game/templateKinds'
import { sideOf } from '../effects/run'
import { WorldError } from '../worlds/store'

/** What a price asks for: gold, a number of one item, or both. */
export interface Price {
  gold: number
  /** Item id; '' when only gold is asked. */
  item: string
  count: number
}

/** Takes the whole price from someone's bag, or nothing when they are short of any of it. */
export function payFrom(world: string, id: string, { gold, item, count }: Price): { paid: boolean; summary: string } {
  const { entity, persist } = sideOf(world, thingRefOf(id))
  const bag = entity.comp(Inventory)
  if (!bag) throw new WorldError(`${entity.name} has no inventory.`)
  const label = item && String(entity.catalog.template(ITEM_TEMPLATES, item)?.label || item)
  const short = [...(bag.gold < gold ? [`${gold} gold`] : []), ...(item && bag.countOf(item) < count ? [`${count}× ${label}`] : [])]
  if (short.length) return { paid: false, summary: `${entity.name} does not have ${short.join(' and ')}` }
  if (item) bag.takeOf(item, count)
  if (gold) bag.changeGold(-gold)
  persist()
  return { paid: true, summary: `${entity.name} paid ${[...(gold ? [`${gold} gold`] : []), ...(item ? [`${count}× ${label}`] : [])].join(' and ')}` }
}
