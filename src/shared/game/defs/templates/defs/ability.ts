import { ABILITY_KIND, ABILITY_TEMPLATES } from '../../../templateKinds'
import { componentTemplate } from '../kinds'

componentTemplate({
  type: ABILITY_TEMPLATES,
  kind: ABILITY_KIND,
  order: 90,
  label: 'Ability',
  plural: 'Abilities',
  icon: 'wand-sparkles',
  port: { type: 'ability', node: 'logic_ability_ref', subgroup: 'gameRules' },
  description: 'abilities and spells: what they cost, cooldown, range, what they take in a battle turn, and the pieces that do their work in a chain',
  root: 'ability',
  pieces: 'What happens when it is used. Each piece runs on an event (OnUse first) and can send the next one.',
  starter: [
    { id: 'cure_wounds', name: 'Cure Wounds', notes: 'Heals someone you touch.', values: { cost: { mana: 4 }, range: 5, targetMode: 'single', targetSide: 'ally', comps: [{ type: 'action.heal', on: 'OnUse', amount: '1d8 + 3' }] } },
    { id: 'fire_bolt', name: 'Fire Bolt', notes: 'A mote of fire at one creature. Costs nothing.', values: { range: 120, targetMode: 'single', targetSide: 'enemy', comps: [{ type: 'action.damage', on: 'OnUse', amount: '1d10', damageType: 'fire' }] } },
    { id: 'guiding_bolt', name: 'Guiding Bolt', notes: 'A flash of radiant light. Skeletons take double.', values: { cost: { mana: 4 }, range: 120, targetMode: 'single', targetSide: 'enemy', comps: [{ type: 'action.damage', on: 'OnUse', amount: '4d6', damageType: 'radiant' }] } },
    {
      id: 'cleave',
      name: 'Cleave',
      notes: 'A sweeping strike that hits a target and adjacent foes beside them.',
      values: {
        cost: { stamina: 3 },
        range: 5,
        targetMode: 'cleave',
        targetSide: 'enemy',
        targetCount: 3,
        areaRadius: 10,
        comps: [
          { type: 'action.attackRoll', on: 'OnUse', emit: 'OnStrikeHit', bonus: 'floor((user.str - 10) / 2)', defenseStat: 'armour' },
          { type: 'action.damage', on: 'OnStrikeHit', amount: '1d8 + floor((user.str - 10) / 2)', damageType: 'slashing' }
        ]
      }
    },
    {
      id: 'magic_missile',
      name: 'Magic Missile',
      notes: 'Hurl three unerring darts of force at one or more targets.',
      values: {
        cost: { mana: 4 },
        range: 120,
        targetMode: 'multi',
        targetSide: 'enemy',
        targetCount: 3,
        allowRepeat: true,
        comps: [{ type: 'action.damage', on: 'OnUse', amount: '1d4 + 1', damageType: 'force' }]
      }
    },
    {
      id: 'dodge',
      name: 'Dodge',
      notes: 'Focus entirely on evasion until the start of your next turn.',
      values: { range: 0, targetMode: 'self', action: 'action', comps: [{ type: 'action.applyBuff', on: 'OnUse', who: 'caster', buff: 'dodging' }] }
    },
    {
      id: 'unarmed_strike',
      name: 'Unarmed Strike',
      notes: 'Fallback melee strike when no weapon is equipped.',
      values: {
        range: 5,
        unarmedOnly: true,
        comps: [
          { type: 'action.attackRoll', on: 'OnUse', emit: 'OnStrikeHit', bonus: 'floor((user.str - 10) / 2)', defenseStat: 'armour' },
          { type: 'action.damage', on: 'OnStrikeHit', amount: 'max(1, 1 + floor((user.str - 10) / 2))', damageType: 'bludgeoning' }
        ]
      }
    },
    { id: 'claws', name: 'Claws', notes: 'Two slashing claw strikes (multi-attack).', values: { range: 5, comps: [{ type: 'action.attackRoll', on: 'OnUse', emit: 'OnStrikeHit', bonus: 'floor((user.str - 10) / 2)', defenseStat: 'armour' }, { type: 'action.damage', on: 'OnStrikeHit', amount: '1d6 + floor((user.str - 10) / 2)', times: 2, damageType: 'slashing' }] } },
    { id: 'bite', name: 'Bite', notes: 'Heavy piercing bite.', values: { range: 5, comps: [{ type: 'action.attackRoll', on: 'OnUse', emit: 'OnStrikeHit', bonus: 'floor((user.str - 10) / 2)', defenseStat: 'armour' }, { type: 'action.damage', on: 'OnStrikeHit', amount: '1d10 + floor((user.str - 10) / 2)', damageType: 'piercing' }] } }
  ]
})
