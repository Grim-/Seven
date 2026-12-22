/** The finite, non-zero numbers in a stored `{ id: number }` record. */
export function numberRecord(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    const n = Number(v)
    if (Number.isFinite(n) && n !== 0) out[k] = n
  }
  return out
}
