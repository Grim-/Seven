/** Whether two stored values are the same: the same object, or written out alike. */
export const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

const isTree = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** As `sameValue`, for two versions of one big value: parts they share are the same object, so only what was made anew is compared. */
export function sameTree(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!isTree(a) || !isTree(b) || Array.isArray(a) !== Array.isArray(b)) return false
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameTree(a[key], b[key]))
}
