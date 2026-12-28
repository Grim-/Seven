/** Parsed dice expression (e.g. `2d6+3`, `1d20`, or a flat integer `5`). */
export interface ParsedDice {
  count: number
  sides: number
  modifier: number
  flat: boolean
  min: number
  max: number
  normalized: string
}

const DICE_RE = /^(\d+)?d(\d+)([+-]\d+)?$/i

/** Parses a dice expression like `2d6`, `1d8+2`, `d20-1`, or a flat integer like `10`. */
export function parseDiceFormula(raw: string): ParsedDice | null {
  const clean = raw.trim().replace(/\s+/g, '')
  if (!clean) return null
  const m = DICE_RE.exec(clean)
  if (m) {
    const count = Math.max(1, Math.min(50, Number(m[1] || 1)))
    const sides = Math.max(2, Math.min(1000, Number(m[2])))
    const modifier = m[3] ? Number(m[3]) : 0
    const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : ''
    return {
      count,
      sides,
      modifier,
      flat: false,
      min: count + modifier,
      max: count * sides + modifier,
      normalized: `${count}d${sides}${modStr}`
    }
  }
  const num = Number(clean)
  if (Number.isFinite(num)) {
    const rounded = Math.round(num)
    return {
      count: 0,
      sides: 0,
      modifier: rounded,
      flat: true,
      min: rounded,
      max: rounded,
      normalized: String(rounded)
    }
  }
  return null
}

/** Rolls a dice formula using the provided PRNG (defaults to `Math.random`). */
export function rollDiceFormula(
  raw: string,
  random: () => number = Math.random
): { total: number; maxRoll: boolean; parsed: ParsedDice } {
  const parsed = parseDiceFormula(raw) ?? {
    count: 1,
    sides: 6,
    modifier: 0,
    flat: false,
    min: 1,
    max: 6,
    normalized: '1d6'
  }
  if (parsed.flat) {
    return { total: parsed.modifier, maxRoll: false, parsed }
  }
  let sum = 0
  for (let i = 0; i < parsed.count; i++) {
    sum += 1 + Math.floor(random() * parsed.sides)
  }
  return {
    total: sum + parsed.modifier,
    maxRoll: sum === parsed.count * parsed.sides,
    parsed
  }
}

/** Formats a compact min–max range label for UI hints (e.g. `2–12`). */
export function diceRangeLabel(raw: string): string | null {
  const parsed = parseDiceFormula(raw)
  if (!parsed) return null
  return parsed.flat ? `${parsed.min}` : `${parsed.min}–${parsed.max}`
}
