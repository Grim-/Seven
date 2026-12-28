import { useMemo } from 'react'
import { tileRect, type TileGrid } from '@shared/spriteAtlas'

/**
 * A sheet's tiles tinted by the value each one has (a terrain type, say), drawn over the sheet at its own pixel size.
 * `valueOf` gives a tile's value ('' leaves it untinted); `tintOf` gives a value's colour.
 */
export function TilePaintLayer({
  grid,
  valueOf,
  tintOf,
  width,
  height
}: {
  grid: TileGrid
  valueOf: (index: number) => string
  tintOf: (value: string) => string
  width: number
  height: number
}) {
  const paths = useMemo(() => {
    const byValue = new Map<string, string[]>()
    for (let row = 0; row < grid.rows; row++) {
      let start = 0
      for (let col = 1; col <= grid.cols; col++) {
        const value = valueOf(row * grid.cols + start)
        if (col < grid.cols && valueOf(row * grid.cols + col) === value) continue
        if (value) {
          const a = tileRect(grid, row * grid.cols + start)
          const b = tileRect(grid, row * grid.cols + col - 1)
          const list = byValue.get(value) ?? []
          list.push(`M${a.x} ${a.y}H${b.x + b.w}V${a.y + a.h}H${a.x}Z`)
          byValue.set(value, list)
        }
        start = col
      }
    }
    return [...byValue].map(([value, parts]) => ({ value, d: parts.join('') }))
  }, [grid, valueOf])
  return (
    <svg className="pointer-events-none absolute left-0 top-0" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {paths.map((p) => (
        <path key={p.value} d={p.d} fillOpacity={0.35} style={{ fill: tintOf(p.value) }} />
      ))}
    </svg>
  )
}
