import { TRAIT_KIND, TRAIT_TEMPLATES } from '../../../templateKinds'
import { componentTemplate } from '../kinds'

componentTemplate({
  type: TRAIT_TEMPLATES,
  kind: TRAIT_KIND,
  order: 80,
  label: 'Trait',
  plural: 'Traits',
  icon: 'sparkles',
  port: { type: 'trait', node: 'logic_trait_ref', subgroup: 'gameRules' },
  description: 'what a thing is: passive stat/filter/visibility pieces, plus reactions that each answer a game signal with their own conditions and effects',
  root: 'trait',
  pieces: 'Passive pieces (Stat bonus, Damage filter, Invisible), abilities, and Reactions (each: a signal, conditions, target, chance, cooldown and its own effects).',
  starter: [
    {
      id: 'static_stride',
      name: 'Static Stride',
      notes: '50% chance whenever you move to charge with Static Charge (+5 lightning damage on your next hit).',
      values: {
        tags: ['lightning'],
        comps: [{ type: 'reaction', id: 'charge_up', signal: 'OnMove', target: 'self', chance: 50, comps: [{ type: 'action.applyBuff', on: 'OnUse', who: 'caster', buff: 'static_charge' }] }]
      }
    },
    {
      id: 'phoenix_rebirth',
      name: 'Phoenix Rebirth',
      notes: 'Upon fatal damage, revives once at 50% Health and consumes this trait.',
      values: {
        maxUses: 1,
        consume: 'remove',
        tags: ['fire', 'rebirth'],
        comps: [{ type: 'reaction', id: 'rise_again', signal: 'OnBeforeDeath', target: 'self', comps: [{ type: 'action.revive', on: 'OnUse', who: 'caster', fraction: 0.5 }] }]
      }
    },
    {
      id: 'stone_hide',
      name: 'Stone Hide',
      notes: 'Ignores all incoming hit damage under 5.',
      values: {
        tags: ['resilient'],
        comps: [{ type: 'buff.damageFilter', mode: 'under', amount: 5 }]
      }
    },
    {
      id: 'unseen',
      name: 'Unseen',
      notes: 'Turns this entity or map object invisible while active.',
      values: {
        tags: ['stealth'],
        comps: [{ type: 'buff.invisible' }]
      }
    },
    {
      id: 'arcane_focus',
      name: 'Arcane Focus',
      notes: '+15 max Mana while active.',
      values: {
        tags: ['arcane'],
        comps: [{ type: 'buff.statBonus', stat: 'mana', amount: 15 }]
      }
    },
    {
      id: 'flammable',
      name: 'Flammable',
      notes: 'Fire damage sets it alight: its own burned flag turns on, which its states can show (charred picture, gone collision). Add a Kill piece if fire should destroy it outright.',
      values: {
        tags: ['flammable'],
        comps: [{ type: 'reaction', id: 'catch_fire', signal: 'OnHurt', when: [{ type: 'is', field: 'type', value: 'fire' }], target: 'self', comps: [{ type: 'world.setFlag', on: 'OnUse', flag: 'burned', value: 'true', scope: 'own' }] }]
      }
    },
    {
      id: 'wooden',
      name: 'Wooden',
      notes: 'Made of wood: takes double fire damage. Pair with Flammable to make it burn.',
      values: {
        tags: ['wood'],
        comps: [{ type: 'buff.statBonus', stat: 'fire_resist', amount: -1 }]
      }
    },
    {
      id: 'stone',
      name: 'Stone',
      notes: 'Made of stone: immune to fire, poison and psychic damage, half damage from slashing and piercing.',
      values: {
        tags: ['stone'],
        comps: [
          { type: 'buff.statBonus', stat: 'fire_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'poison_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'psychic_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'slashing_resist', amount: 0.5 },
          { type: 'buff.statBonus', stat: 'piercing_resist', amount: 0.5 }
        ]
      }
    },
    {
      id: 'metal',
      name: 'Metal',
      notes: 'Made of metal: immune to poison and psychic damage, half damage from slashing and piercing, double from lightning.',
      values: {
        tags: ['metal'],
        comps: [
          { type: 'buff.statBonus', stat: 'poison_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'psychic_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'slashing_resist', amount: 0.5 },
          { type: 'buff.statBonus', stat: 'piercing_resist', amount: 0.5 },
          { type: 'buff.statBonus', stat: 'lightning_resist', amount: -1 }
        ]
      }
    },
    {
      id: 'glass',
      name: 'Glass',
      notes: 'Made of glass: double damage from bludgeoning and thunder, immune to poison and psychic damage.',
      values: {
        tags: ['glass'],
        comps: [
          { type: 'buff.statBonus', stat: 'bludgeoning_resist', amount: -1 },
          { type: 'buff.statBonus', stat: 'thunder_resist', amount: -1 },
          { type: 'buff.statBonus', stat: 'poison_resist', amount: 1 },
          { type: 'buff.statBonus', stat: 'psychic_resist', amount: 1 }
        ]
      }
    },
    {
      id: 'battle_grit',
      name: 'Battle Grit',
      notes: '+10 max Health while active.',
      values: {
        tags: ['martial'],
        comps: [{ type: 'buff.statBonus', stat: 'health', amount: 10 }]
      }
    }
  ]
})
