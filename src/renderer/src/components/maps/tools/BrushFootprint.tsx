import { brushShapeOf } from '@shared/extensions/brushes'
import { areaFrom0 } from '@shared/mapLayers/area'
import { tileOf } from '@shared/mapLayers/chunk'

/** Cells a footprint picture shows across (its brush drawn at this size). */
const SPAN = 9

/** The cells a brush shape paints, drawn from the shape itself with the brush's falloff and density. */
export function BrushFootprint({ shape, falloff, density }: { shape: string; falloff: number; density: number }) {
  const def = brushShapeOf(shape)
  const cells = new Set<number>()
  def?.sampleInto(cells, Math.floor(SPAN / 2), Math.floor(SPAN / 2), SPAN, areaFrom0(SPAN, SPAN), { falloff, density, seed: 7 })
  return (
    <svg viewBox={`0 0 ${SPAN} ${SPAN}`} preserveAspectRatio="xMidYMid meet">
      {[...cells].map((tile) => {
        const [x, y] = tileOf(tile)
        return <rect key={tile} x={x} y={y} width={0.9} height={0.9} className="fill-accent" />
      })}
    </svg>
  )
}
