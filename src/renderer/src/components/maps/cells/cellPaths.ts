import type { Segment } from '@shared/game/cellBorders'
import type { MapCell } from '@shared/game/geography'

export type CellOwners = Readonly<Record<string, string>>

/**
 * How loudly cells and regions are drawn:
 * - `cells`: working on cells; every cell edge shows, with regions over them.
 * - `clear`: nothing else in hand; regions read like a political map (fills, borders, names).
 * - `subtle`: another tool is in use; regions stay readable but step back.
 * - `soft`: part of the stage (player views); only soft edges where regions meet.
 */
export type CellLook = 'cells' | 'clear' | 'subtle' | 'soft'

const REGION_TINTS = [
  'var(--color-tint-cyan)',
  'var(--color-tint-amber)',
  'var(--color-tint-purple)',
  'var(--color-tint-green)',
  'var(--color-tint-sky)',
  'var(--color-tint-red)',
  'var(--color-tint-yellow)',
  'var(--color-accent)'
]

/** A region's tint, the same every time for the same key. */
export function regionTint(key: string): string {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return REGION_TINTS[(h >>> 0) % REGION_TINTS.length]
}

/** A cell as an SVG path (outline and holes, for `fillRule="evenodd"`). */
export function cellPath(cell: MapCell): string {
  return [cell.outline, ...cell.holes].map((ring) => 'M' + ring.map((p) => p.x + ',' + p.y).join('L') + 'Z').join('')
}

/** Border segments as one SVG path. */
export function segmentsPath(segments: readonly Segment[]): string {
  return segments.map(([a, b]) => 'M' + a.x + ',' + a.y + 'L' + b.x + ',' + b.y).join('')
}
