import { registerDefType, type StarterDef } from '../defs'

/** Every file in rulesets/ is one built-in ruleset. */
const STARTERS = Object.values(import.meta.glob<{ default: StarterDef }>('./rulesets/*.ts', { eager: true })).map((m) => m.default)

export const RULESET = 'ruleset'
export const DEFAULT_RULESET = 'dnd5e'

registerDefType({
  type: RULESET,
  order: 35,
  label: 'Ruleset',
  plural: 'Rulesets',
  icon: 'scroll',
  description: 'how characters level: the XP each level needs, the proficiency bonus, and the level cap',
  params: {
    xpToNext: { label: 'XP to next level', kind: 'formula', default: '100 * level', description: 'XP needed to go from level to level + 1. pick(level, a, b, …) writes a table.' },
    proficiencyBonus: { label: 'Proficiency bonus', kind: 'formula', default: '2', description: 'Added to proficient checks, times the proficiency tier. level is the character level.' },
    maxLevel: { label: 'Level cap', kind: 'number', default: 20, min: 1, description: 'XP stops raising the level here. Grants can still go past it.' }
  },
  starter: STARTERS,
  line: (def) => `cap ${String(def.values.maxLevel)} · proficiency ${String(def.values.proficiencyBonus)}`,
  addTo: (data, def) => {
    data.rulesets[def.id] = {
      id: def.id,
      label: def.name,
      description: def.notes || undefined,
      xpToNext: String(def.values.xpToNext),
      proficiencyBonus: String(def.values.proficiencyBonus),
      maxLevel: Math.max(1, Math.floor(Number(def.values.maxLevel)))
    }
  }
})
