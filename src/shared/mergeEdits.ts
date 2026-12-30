import { sameValue } from './sameValue'

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value) && !ArrayBuffer.isView(value)

function merged(base: unknown, ours: unknown, theirs: unknown): unknown {
  if (ours === theirs || sameValue(ours, base)) return theirs
  if (sameValue(theirs, base)) return ours
  if (!isFields(base) || !isFields(ours) || !isFields(theirs)) return ours
  const out: Fields = {}
  for (const key of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
    const value = merged(base[key], ours[key], theirs[key])
    if (value !== undefined) out[key] = value
  }
  return out
}

/** `ours` and `theirs`, both edited from `base`, put together field by field; a field (or list) both changed keeps ours. */
export const mergeEdits = <T>(base: T, ours: T, theirs: T): T => merged(base, ours, theirs) as T
