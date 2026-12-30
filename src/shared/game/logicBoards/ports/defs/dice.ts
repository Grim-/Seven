import {
  compAt,
  numberValue,
  registerGraphConversion,
  registerGraphType
} from '../../../../graphTypes'
import { parseDiceFormula, rollDiceFormula } from '../../../../graphTypes/dice'

registerGraphType({
  id: 'dice',
  label: 'Dice Roll',
  domain: 'dice',
  discrete: true,
  fieldable: false,
  widget: 'dice',
  tone: 'cyan',
  family: 'Numbers',
  order: 16,
  valueNode: {
    id: 'logic_dice',
    label: 'Dice Roll',
    subgroup: 'basic',
    icon: 'Dices',
    default: { kind: 'dice', formula: '2d6' }
  },
  inline: (raw) => {
    if (typeof raw === 'string') return { kind: 'dice', formula: raw.trim() || '1d6' }
    if (typeof raw === 'number' && Number.isFinite(raw)) return { kind: 'dice', formula: String(Math.round(raw)) }
    return null
  },
  stored: (value) => (value.kind === 'dice' ? value.formula : null)
})

/** Rolling a Dice Roll directly into a Number (`float`, `int`, or `poly`) rolls the expression cleanly. */
registerGraphConversion({
  id: 'dice-to-number',
  order: 42,
  applies: (from, to) => from.type === 'dice' && (to.type === 'float' || to.type === 'int' || to.type === 'poly'),
  resolve: (_from, to) => ({
    result: to.type === 'poly' ? { type: 'int' } : to,
    step: 'rolls the dice expression'
  }),
  rolls: true,
  convert: (value, _from, to, ctx) => {
    const formula = value.kind === 'dice' ? value.formula : '1d6'
    const { total } = rollDiceFormula(formula, ctx.random)
    return numberValue(to.type === 'int' ? 'int' : 'float', [total])
  }
})

/** Text into a Dice Roll port parses the formula text. */
registerGraphConversion({
  id: 'string-to-dice',
  order: 43,
  applies: (from, to) => from.type === 'string' && to.type === 'dice',
  resolve: (_from, to) => ({ result: to, step: 'reads text as dice formula' }),
  convert: (value) => {
    const raw = value.kind === 'string' ? value.value.trim() : '1d6'
    const parsed = parseDiceFormula(raw)
    return { kind: 'dice', formula: parsed ? parsed.normalized : raw || '1d6' }
  }
})

/** Flat Number into a Dice Roll port becomes a flat dice value. */
registerGraphConversion({
  id: 'number-to-dice',
  order: 44,
  applies: (from, to) => (from.type === 'int' || from.type === 'float') && to.type === 'dice',
  resolve: (_from, to) => ({ result: to, step: 'uses number as flat roll' }),
  convert: (value) => {
    const n = value.kind === 'number' && value.lanes[0] !== undefined ? Math.round(compAt(value.lanes[0], 0, 1)) : 0
    return { kind: 'dice', formula: String(n) }
  }
})

/** Dice Roll into a Text port yields its formula string. */
registerGraphConversion({
  id: 'dice-to-string',
  order: 45,
  applies: (from, to) => from.type === 'dice' && to.type === 'string',
  resolve: (_from, to) => ({ result: to, step: 'formats dice formula as text' }),
  convert: (value) => ({ kind: 'string', value: value.kind === 'dice' ? value.formula : '1d6' })
})
