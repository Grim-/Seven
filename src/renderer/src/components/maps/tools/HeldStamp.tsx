import { useEffect, useRef } from 'react'
import type { MapValue } from '@shared/graphTypes'
import { materialOfCode } from '@shared/extensions/mapGen/materials'

/**
 * A held stamp as it will land: each cell in its material's colour (Empty cells clear), at the map's tile size, centred
 * on the pointer, or `shift` cells from it. `cells` is the size it lands at when `map` is a smaller draft of it.
 */
export function HeldStamp({
  map,
  tileW,
  tileH,
  cells = map,
  shift = { columns: 0, rows: 0 }
}: {
  map: MapValue
  tileW: number
  tileH: number
  cells?: { width: number; height: number }
  shift?: { columns: number; rows: number }
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const draw = canvas.current?.getContext('2d')
    if (!draw) return
    const image = draw.createImageData(map.width, map.height)
    for (let i = 0; i < map.tiles.length; i++) {
      const color = map.tiles[i] ? materialOfCode(map.tiles[i])?.color : undefined
      if (!color) continue
      image.data.set([color[0] * 255, color[1] * 255, color[2] * 255, color[3] * 255], i * 4)
    }
    draw.putImageData(image, 0, 0)
  }, [map])
  return (
    <canvas
      ref={canvas}
      width={map.width}
      height={map.height}
      className="-translate-x-1/2 -translate-y-1/2 outline outline-1 outline-accent [image-rendering:pixelated]"
      style={{ width: cells.width * tileW, height: cells.height * tileH, marginLeft: shift.columns * tileW, marginTop: shift.rows * tileH }}
    />
  )
}
