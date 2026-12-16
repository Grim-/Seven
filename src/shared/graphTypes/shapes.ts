import { compOver, gridOf, type Comp, type Grid, type ShapeCollection, type ShapeItem } from './values'

/** One shape per separate 4-connected area of `comp` at 0.5 or more, numbered left to right, top to bottom. */
export function shapesOfAreas(comp: Comp, width: number, height: number): ShapeCollection {
  const values = compOver(comp, width, height)
  const index = new Int32Array(width * height)
  const items: ShapeItem[] = []
  const stack: number[] = []
  for (let start = 0; start < values.length; start++) {
    if (index[start] || values[start] < 0.5) continue
    const n = items.length + 1
    let x0 = width
    let y0 = height
    let x1 = -1
    let y1 = -1
    index[start] = n
    stack.push(start)
    while (stack.length) {
      const i = stack.pop()!
      const x = i % width
      const y = Math.floor(i / width)
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
      const near = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1]
      for (const j of near) {
        if (j < 0 || index[j] || values[j] < 0.5) continue
        index[j] = n
        stack.push(j)
      }
    }
    items.push({ id: `area_${n}`, tags: [], bounds: { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } })
  }
  return { width, height, items, index }
}

/** Every cell's shape number (0 = none). */
export const shapeNumbers = (shapes: ShapeCollection): Grid => gridOf(shapes.width, shapes.height, Float32Array.from(shapes.index))

/** 1 where any shape covers the cell, else 0. */
export const shapeCoverage = (shapes: ShapeCollection): Grid =>
  gridOf(shapes.width, shapes.height, Float32Array.from(shapes.index, (n) => (n ? 1 : 0)))
