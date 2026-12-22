import { registerDefType, type StarterDef } from './defs'

const ATTRIBUTES: [string, string, string][] = [
  ['str', 'Strength', 'Raw physical force, breaking doors, or resisting being pushed.'],
  ['dex', 'Dexterity', 'Quick reflexes, dodging hazards, or delicate manual precision.'],
  ['con', 'Constitution', 'Enduring hardship, holding breath, or shrugging off exhaustion.'],
  ['int', 'Intelligence', 'Recalling facts, deciphering puzzles, or logical analysis.'],
  ['wis', 'Wisdom', 'Noticing subtle cues, trusting gut instincts, or steadying the mind.'],
  ['cha', 'Charisma', 'Commanding a room, charming strangers, or projecting authority.']
]

const SKILLS: [string, string, string, string][] = [
  ['acrobatics', 'Acrobatics', 'dex', 'Balance, tumbling, leaping, and staying upright on treacherous footing.'],
  ['animal_handling', 'Animal Handling', 'wis', 'Calming, guiding, or reading the mood of beasts and mounts.'],
  ['arcana', 'Arcana', 'int', 'Lore of spells, magical items, planar phenomena, and runic wards.'],
  ['athletics', 'Athletics', 'str', 'Climbing, swimming, jumping, and overpowering foes in close quarters.'],
  ['deception', 'Deception', 'cha', 'Bluffing, disguising intent, and selling convincing falsehoods.'],
  ['history', 'History', 'int', 'Recalling empires, legends, wars, lineages, and past events.'],
  ['insight', 'Insight', 'wis', 'Reading body language, sensing lies, and uncovering true motives.'],
  ['intimidation', 'Intimidation', 'cha', 'Coercing compliance through threats, posture, or sheer presence.'],
  ['investigation', 'Investigation', 'int', 'Searching for clues, hidden mechanisms, traps, and deductions.'],
  ['medicine', 'Medicine', 'wis', 'Stabilizing the wounded, diagnosing ailments, and treating trauma.'],
  ['nature', 'Nature', 'int', 'Knowledge of terrain, plants, weather, and wild creatures.'],
  ['perception', 'Perception', 'wis', 'Spotting hidden threats, ambushes, details, and distant sounds.'],
  ['performance', 'Performance', 'cha', 'Captivating an audience through music, storytelling, or acting.'],
  ['persuasion', 'Persuasion', 'cha', 'Negotiating in good faith, haggling prices, and winning allies.'],
  ['religion', 'Religion', 'int', 'Knowledge of deities, rites, sacred symbols, and ancient orders.'],
  ['sleight_of_hand', 'Sleight of Hand', 'dex', 'Pickpocketing, palming objects, and subtle manual trickery.'],
  ['stealth', 'Stealth', 'dex', 'Moving unseen, slipping past guards, and masking your presence.'],
  ['survival', 'Survival', 'wis', 'Tracking quarry, foraging, navigating wilds, and making safe camp.']
]

const modifier = (stat: string) => `floor((user.${stat} - 10) / 2)`

const STARTER: StarterDef[] = [
  ...ATTRIBUTES.map(([stat, name, notes]) => ({ id: stat, name, notes, values: { group: 'attribute', dice: '1d20', bonus: modifier(stat) } })),
  ...SKILLS.map(([id, name, stat, notes]) => ({ id, name, notes, values: { group: 'skill', dice: '1d20', bonus: modifier(stat) } }))
]

registerDefType({
  type: 'check',
  order: 50,
  label: 'Check',
  plural: 'Checks',
  icon: 'dices',
  port: { type: 'check', node: 'logic_check_ref', subgroup: 'gameRules' },
  description: 'rolls the game asks a character for, such as Perception or a Strength check: the dice and the bonus from the roller’s stats',
  params: {
    group: { label: 'Group', kind: 'text', default: 'skill', description: 'Where it is listed, such as attribute or skill.' },
    dice: { label: 'Dice', kind: 'formula', default: '1d20', description: 'The roll. Dice like 1d20; max(1d20, 1d20) keeps the higher of two.' },
    bonus: { label: 'Bonus', kind: 'formula', default: '0', description: 'Added to the roll. Reads the roller’s stats as user.<stat id>, such as floor((user.wis - 10) / 2).' }
  },
  starter: STARTER,
  line: (def) => `${String(def.values.dice)} + ${String(def.values.bonus)}`,
  addTo: (data, def) => {
    data.checks.push({
      id: def.id,
      label: def.name,
      description: def.notes || undefined,
      group: String(def.values.group),
      dice: String(def.values.dice),
      bonus: String(def.values.bonus)
    })
  }
})
