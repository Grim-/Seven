import { BUFF_KIND, BUFF_TEMPLATES } from '../../../templateKinds'
import { componentTemplate } from '../kinds'

componentTemplate({
  type: BUFF_TEMPLATES,
  kind: BUFF_KIND,
  order: 70,
  label: 'Buff',
  plural: 'Buffs',
  icon: 'sparkle',
  port: { type: 'buff', node: 'logic_buff_ref', subgroup: 'gameRules' },
  description: 'buffs and debuffs: how long they last, how they stack, and the pieces that do their work (damage over time, stat changes)',
  root: 'buff',
  pieces: 'What it does while it lasts: damage over time, stat changes.',
  starter: [
    { id: 'poisoned', name: 'Poisoned', notes: '1 poison damage every 10 minutes for an hour. Stacks up to 3 times.', values: { duration: 3600, potency: 1, maxStacks: 3, comps: [{ type: 'buff.damageOverTime', damageType: 'poison', perHit: 1, every: 600 }] } },
    { id: 'well_fed', name: 'Well fed', notes: '+2 most Health for 6 hours.', values: { duration: 21600, comps: [{ type: 'buff.statBonus', stat: 'health', amount: 2 }] } },
    { id: 'well_rested', name: 'Well Rested', notes: 'Restored by a safe rest point: +1 Armour and +10% defeat recovery rate for 12 hours.', values: { duration: 43200, tags: ['rest'], comps: [{ type: 'buff.statBonus', stat: 'armour', amount: 1 }, { type: 'buff.statBonus', stat: 'recovery_rate', amount: 0.1 }] } },
    { id: 'shielded', name: 'Shielded', notes: '+2 Armour for a minute.', values: { duration: 60, comps: [{ type: 'buff.statBonus', stat: 'armour', amount: 2 }] } },
    {
      id: 'dodging',
      name: 'Dodging',
      notes: 'Focused on evasion until your next turn: incoming attack rolls suffer disadvantage.',
      values: {
        duration: 0,
        endsOn: ['OnTurnStart'],
        tags: ['condition', 'dodge'],
        comps: [{ type: 'buff.rollModifier', scope: 'incoming', mode: 'disadvantage' }]
      }
    },
    {
      id: 'static_charge',
      name: 'Static Charge',
      notes: 'Your next hit discharges 5 lightning damage.',
      values: {
        duration: 30,
        tags: ['lightning'],
        comps: [
          {
            type: 'reaction',
            id: 'discharge_lightning',
            signal: 'OnHit',
            target: 'triggerTarget',
            comps: [
              { type: 'action.removeBuff', on: 'OnUse', who: 'caster', buff: 'static_charge', count: 1 },
              { type: 'action.damage', on: 'OnUse', who: 'target', amount: '5', damageType: 'lightning' }
            ]
          }
        ]
      }
    }
  ]
})
