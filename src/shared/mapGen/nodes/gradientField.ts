import type { MapOutputSpec } from '@shared/graphTypes'
import { fieldValue, type sizeIn } from './io'
import { FloatPort } from './ports'

/** What the gradient nodes share: their 0–1 span, their one output, and how they fill the map. */
export const UNIT = { min: 0, max: 1, step: 0.01 }
export const GRADIENT_OUT: readonly MapOutputSpec[] = [new FloatPort('out', 'Gradient', { hint: '0–1 per cell' })]

/**
 * A field over the cells a node works out (`sizeIn`) from `at(x, y, cell)`, with x and y as shares of the width and height
 * of all they are part of (0–1, cell centres); `cell` reads the node's per-cell settings.
 */
export function gradientField(cells: ReturnType<typeof sizeIn>, at: (x: number, y: number, cell: number) => number) {
  const { column, row, width, height, whole } = cells
  const values = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) values[y * width + x] = Math.max(0, Math.min(1, at((column + x + 0.5) / whole.width, (row + y + 0.5) / whole.height, y * width + x)))
  return fieldValue(width, height, values)
}

/** `t` eased by a falloff power. */
export const bend = (t: number, power: number) => Math.pow(t, Math.max(0.05, power))
