import { CHARACTER_KIND, CHARACTER_TEMPLATES } from '../../../templateKinds'
import { entityTemplate } from '../kinds'

entityTemplate({
  type: CHARACTER_TEMPLATES,
  kind: CHARACTER_KIND,
  order: 110,
  label: 'Character template',
  plural: 'Character templates',
  icon: 'person-standing',
  port: { type: 'characterTemplate', node: 'logic_character_template_ref', subgroup: 'characters' },
  description: 'what every character in the game is made of: stats, Health and the other resources, buffs, a spell book, inventory and equipment. A character sheet joining the game is built from one',
  components: 'The components each character starts with. Stats with no base value use the stat default.',
  starter: [
    {
      id: 'adventurer',
      name: 'Adventurer',
      notes: 'Body (stats and health), Stamina, buffs, an empty spell book, a 20-stack inventory, and equipment with the starter slots (belt slots come from the Belt slots stat).',
      values: {
        components: [
          { type: 'body', stat: 'health', base: {} },
          { type: 'progression', level: 1, xp: 0 },
          { type: 'tags', values: [] },
          { type: 'traits' },
          { type: 'resource', stat: 'stamina' },
          { type: 'resource', stat: 'mana' },
          { type: 'buffs' },
          { type: 'abilities', comps: [] },
          { type: 'inventory', slots: 20 },
          { type: 'equipment' }
        ]
      }
    }
  ]
})
