import type { GeneratedPart, GeneratedSource } from '../mapGen/generatedSource'
import type { TileArea } from '../mapLayers/collision'

/**
 * A generator's result over each of a batch's chunk areas (`areas`, by chunk key, in cells of the map it goes into, its
 * top-left cell at `at` there), as far past them as `reach`: one part per row of the batch's chunks (the area spanning
 * that row's chunks), so a batch never asks for more than its own rows. Chunks the result doesn't reach get none.
 */
export async function generatedParts(source: GeneratedSource, areas: ReadonlyMap<string, TileArea>, reach: number, at: { column: number; row: number } = { column: 0, row: 0 }): Promise<Map<string, GeneratedPart>> {
  const rows = new Map<number, TileArea[]>()
  for (const area of areas.values()) rows.set(area.row, [...(rows.get(area.row) ?? []), area])
  const byRow = new Map<number, GeneratedPart>()
  for (const [row, spans] of rows) {
    const column = Math.min(...spans.map((a) => a.column)) - at.column
    const right = Math.max(...spans.map((a) => a.column + a.columns)) - at.column
    const top = row - at.row
    const bottom = top + spans[0].rows
    if (right <= 0 || bottom <= 0 || column >= source.width || top >= source.height) continue
    byRow.set(row, await source.over({ column: column - reach, row: top - reach, columns: right - column + 2 * reach, rows: bottom - top + 2 * reach }))
  }
  const out = new Map<string, GeneratedPart>()
  for (const [key, area] of areas) {
    const part = byRow.get(area.row)
    if (part) out.set(key, part)
  }
  return out
}
