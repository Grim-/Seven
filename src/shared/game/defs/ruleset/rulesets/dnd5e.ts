import type { StarterDef } from '../../defs'

export default {
  id: 'dnd5e',
  name: 'D&D 5e',
  notes: 'Fifth edition levelling: the XP table from 300 XP for level 2 to 355,000 for level 20, and a proficiency bonus of +2 rising by 1 every 4 levels.',
  values: {
    xpToNext: 'pick(level, 300, 600, 1800, 3800, 7500, 9000, 11000, 14000, 16000, 21000, 15000, 20000, 20000, 25000, 30000, 30000, 40000, 40000, 50000)',
    proficiencyBonus: '2 + floor((level - 1) / 4)',
    maxLevel: 20
  }
} satisfies StarterDef
