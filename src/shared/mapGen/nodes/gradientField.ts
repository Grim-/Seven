import type { GraphOutputSpec } from '@shared/graphTypes'
import { fieldValue } from './io'

/** What the gradient nodes share: their 0–1 span, their one output, and how they fill the map. */
export const UNIT = { min: 0, max: 1, step: 0.01 }
export const GRADIENT_OUT: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Gradient', hint: '0–1 per cell', type: { type: 'float', rank: 'field' } }]

/**
 * A field over the map from `at(x, y, cell)`, with x and y as shares of its width and height (0–1, cell
 * centres); `cell` reads the node's per-cell settings.
 */
export function gradientField(width: number, height: number, at: (x: number, y: number, cell: number) => number) {
  const values = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) values[y * width + x] = Math.max(0, Math.min(1, at((x + 0.5) / width, (y + 0.5) / height, y * width + x)))
  return fieldValue(width, height, values)
}

/** `t` eased by a falloff power. */
export const bend = (t: number, power: number) => Math.pow(t, Math.max(0.05, power))
