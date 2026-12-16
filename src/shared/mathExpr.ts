/**
 * Inline math for typed numbers: `64/2`, `2*pi`, `-(3+4)^2`, `max(8, 3*4)`. Numbers, + − × ÷ % ^,
 * brackets, `pi` / `e`, and the functions below. NaN when the text is not a sum it can work out.
 */
const FUNCS: Record<string, (...a: number[]) => number> = {
  abs: Math.abs,
  sqrt: Math.sqrt,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  log: Math.log,
  exp: Math.exp
}
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 }
const TOKEN = /\s*(\d*\.?\d+(?:e[+-]?\d+)?|[a-z_]+|[-+*/%^(),])/giy

export function evalMathExpr(text: string): number {
  const tokens: string[] = []
  TOKEN.lastIndex = 0
  const src = text.trim()
  while (TOKEN.lastIndex < src.length) {
    const m = TOKEN.exec(src)
    if (!m) return NaN
    tokens.push(m[1].toLowerCase())
  }
  let at = 0
  const peek = () => tokens[at]
  const take = (t: string) => (tokens[at] === t ? (at++, true) : false)

  const atom = (): number => {
    const t = tokens[at++]
    if (t === undefined) return NaN
    if (t === '(') {
      const v = sum()
      return take(')') ? v : NaN
    }
    if (t === '-') return -power()
    if (t === '+') return power()
    if (/^[\d.]/.test(t)) return Number(t)
    if (t in CONSTS) return CONSTS[t]
    const fn = FUNCS[t]
    if (!fn || !take('(')) return NaN
    const args = [sum()]
    while (take(',')) args.push(sum())
    return take(')') ? fn(...args) : NaN
  }
  const power = (): number => {
    const base = atom()
    return take('^') ? Math.pow(base, power()) : base
  }
  const product = (): number => {
    let v = power()
    for (;;) {
      if (take('*')) v *= power()
      else if (take('/')) v /= power()
      else if (take('%')) v %= power()
      else return v
    }
  }
  const sum = (): number => {
    let v = product()
    for (;;) {
      if (take('+')) v += product()
      else if (take('-')) v -= product()
      else return v
    }
  }
  const value = sum()
  return peek() === undefined ? value : NaN
}
