/** FNV-1a of a string, as an unsigned 32-bit number. */
function fnv(text: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** A graph's seed as a number: a number as it is, text hashed. */
export const seedNumber = (seed: string | number): number => (typeof seed === 'number' ? seed >>> 0 : fnv(String(seed)))

/** A node's seed: the graph's, mixed with the node's own when it is set (0 = none). */
export const mixSeed = (graphSeed: number, own: number): number => (Number.isFinite(own) && own !== 0 ? fnv(`${graphSeed}#${own}`) : graphSeed)

/** A stable 0..1 number from a seed and a salt (the same pair always gives the same number). */
export function seededUnit(seed: number, salt: string): number {
  let h = (seed ^ 2166136261) >>> 0
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  h ^= h >>> 15
  h = Math.imul(h, 2246822507) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 3266489909) >>> 0
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** A short hash of any text (cache keys). */
export const hashText = (text: string): string => fnv(text).toString(36)

/** A fresh random seed, as a graph keeps it (a short word). */
export const newSeed = (): string => Math.random().toString(36).slice(2, 10)

/** JSON with object keys in order, so equal settings always give equal text. */
export function stableText(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableText).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableText(v)}`).join(',')}}`
}
