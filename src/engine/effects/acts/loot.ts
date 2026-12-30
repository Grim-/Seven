import { entryLink } from '@shared/game/core'
import { Inventory } from '@shared/game/components'
import { ITEM_KIND, ITEM_TEMPLATES } from '@shared/game/templateKinds'
import { lootTablesStore } from '../../lootTables/store'
import { registerWorldAct } from '../acts'

registerWorldAct('roll_loot', (data, { target, catalog, random }) => {
  const table = String(data.table ?? '')
  const bag = target.comp(Inventory)
  if (!table) return null
  if (!bag) return `${target.named} has nothing to put loot in.`
  const drop = lootTablesStore.roll(table, random)
  const got: string[] = []
  for (const item of drop.items) {
    const def = catalog.template(ITEM_TEMPLATES, item.itemId)
    const given = def ? bag.give(def, item.quantity) : 0
    if (given) got.push(`${given}× ${entryLink(ITEM_KIND, item.itemId)}`)
  }
  if (drop.gold > 0) {
    bag.changeGold(drop.gold)
    got.push(`${drop.gold} gold`)
  }
  return got.length ? `${target.named} received ${got.join(' and ')}.` : `${target.named} found nothing.`
})
