/** A number at a point of a lifetime: `t` 0 = birth, 1 = death. */
export interface CurveStop {
  t: number
  value: number
}

/** A colour at a point of a lifetime: `color` is `#rrggbb` or a theme colour's id, `alpha` its opacity. */
export interface ColorStop {
  t: number
  color: string
  alpha: number
}

/** One tile cut from a tilesheet in the vault. */
export interface SpriteCrop {
  assetId: string
  col: number
  row: number
  tileW: number
  tileH: number
  previewDataUrl?: string
}

/** What a sprite is drawn from: a tile crop, else a vault picture, else a registered sprite's id. */
export interface SpriteSelection {
  sprite?: string
  customAssetId?: string
  customTileCrop?: SpriteCrop
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const record = (raw: unknown): Record<string, unknown> | null => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null)

/** Stops read from what a control stored; null unless every one is whole and finite. */
function stopsOf<T>(raw: unknown, read: (r: Record<string, unknown>) => T | null): T[] | null {
  if (!Array.isArray(raw)) return null
  const out = raw.map((s) => {
    const r = record(s)
    return r && finite(r.t) ? read(r) : null
  })
  return out.every((s): s is T => s !== null) ? out : null
}

export const curveStopsOf = (raw: unknown): CurveStop[] | null => stopsOf(raw, (r) => (finite(r.value) ? { t: r.t as number, value: r.value } : null))

export const colorStopsOf = (raw: unknown): ColorStop[] | null =>
  stopsOf(raw, (r) => (typeof r.color === 'string' && r.color && finite(r.alpha) ? { t: r.t as number, color: r.color, alpha: r.alpha } : null))

function cropOf(raw: unknown): SpriteCrop | null {
  const r = record(raw)
  if (!r || typeof r.assetId !== 'string' || ![r.col, r.row, r.tileW, r.tileH].every(finite)) return null
  const crop: SpriteCrop = { assetId: r.assetId, col: r.col as number, row: r.row as number, tileW: r.tileW as number, tileH: r.tileH as number }
  return typeof r.previewDataUrl === 'string' ? { ...crop, previewDataUrl: r.previewDataUrl } : crop
}

/** A sprite selection read from what a control stored (a sprite id alone, or the selection); null if it names nothing. */
export function spriteSelectionOf(raw: unknown): SpriteSelection | null {
  if (typeof raw === 'string') return raw ? { sprite: raw } : null
  const r = record(raw)
  if (!r) return null
  const out: SpriteSelection = {}
  if (typeof r.sprite === 'string' && r.sprite) out.sprite = r.sprite
  if (typeof r.customAssetId === 'string' && r.customAssetId) out.customAssetId = r.customAssetId
  const crop = cropOf(r.customTileCrop)
  if (crop) out.customTileCrop = crop
  return Object.keys(out).length ? out : null
}
