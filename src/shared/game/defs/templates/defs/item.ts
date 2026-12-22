import { ITEM_KIND, ITEM_TEMPLATES } from '../../../templateKinds'
import { componentTemplate } from '../kinds'

const ATTACK = {
  type: 'ability',
  id: 'attack',
  label: 'Attack',
  description: 'Strike a target within weapon reach using your equipped weapon.',
  weaponRange: true,
  comps: [
    { type: 'action.attackRoll', on: 'OnUse', emit: 'OnStrikeHit', bonus: 'floor((user.str - 10) / 2)', defenseStat: 'armour' },
    { type: 'action.weaponHit', on: 'OnStrikeHit' }
  ]
}

componentTemplate({
  type: ITEM_TEMPLATES,
  kind: ITEM_KIND,
  order: 100,
  label: 'Item',
  plural: 'Items',
  icon: 'package',
  port: { type: 'item', node: 'logic_item_ref', subgroup: 'gameRules' },
  description: 'items: price, weight, stacking, whether using one uses it up, and the pieces that make it a weapon, armour or something to use',
  root: 'item',
  pieces: 'What it does: worn (stat changes), wielded (a weapon), used (pieces that run on OnUse), resources kept on the item (charges, a magazine), and abilities it gives while worn or carried (a weapon\'s attacks are abilities with Weapon hit).',
  starter: [
    { id: 'healing_draught', name: 'Healing draught', notes: 'A ruby-red restorative tonic that rapidly knits wounds and restores 2d4 + 2 Health.', values: { value: 50, weight: 0.5, maxStack: 10, usedUp: true, comps: [{ type: 'action.heal', on: 'OnUse', amount: '2d4 + 2' }] } },
    { id: 'shortsword', name: 'Shortsword', notes: 'A balanced steel blade suited for swift close-quarters strikes.', values: { value: 10, weight: 2, comps: [{ type: 'item.weapon', slots: ['mainHand'], range: 5, damage: '1d6', damageType: 'slashing' }, ATTACK] } },
    { id: 'shortbow', name: 'Shortbow', notes: 'A compact recurve bow built for agile ranged shots up to 80 feet.', values: { value: 25, weight: 2, comps: [{ type: 'item.weapon', slots: ['mainHand'], range: 80, damage: '1d6', damageType: 'piercing' }, ATTACK] } },
    { id: 'leather_armour', name: 'Leather armour', notes: 'Boiled and stitched hide jerkin offering light protection without hindering movement.', values: { value: 10, weight: 10, comps: [{ type: 'item.wear', slots: ['chest'], bonuses: { armour: 1 } }] } }
  ]
})
