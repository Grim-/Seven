export function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The place of one of `weights`, picked as often as they weigh against each other; -1 when none weighs anything. */
export function weightedIndex(weights: readonly number[], random: () => number = Math.random): number {
  let left = random() * weights.reduce((sum, w) => sum + Math.max(0, w), 0)
  const at = weights.findIndex((w) => w > 0 && (left -= w) < 0)
  // Adding fractions up can leave a hair over the last one, which is then the one picked.
  return at >= 0 ? at : weights.findLastIndex((w) => w > 0)
}

/** Takes one of what is `left` in a bag at random, filling it with `all` again once it is empty; null when `all` is empty too. */
export function drawFromBag<T>(all: readonly T[], left: readonly T[], random: () => number = Math.random): { picked: T; left: T[] } | null {
  const bag = left.length ? left : all
  if (!bag.length) return null
  const at = Math.floor(random() * bag.length)
  return { picked: bag[at], left: bag.filter((_, i) => i !== at) }
}

export function drawn<T>(list: readonly T[], count: number): T[] {
  return shuffled(list).slice(0, Math.max(0, count))
}
