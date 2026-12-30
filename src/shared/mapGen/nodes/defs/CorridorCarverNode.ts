import { BUILTIN_CORRIDOR_STYLES, binaryOf, fieldFromBinary } from 'agent_map_gen'
import { cloneMap, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { boolIn, fieldIn, intPickIn, numIn, placeOf, rangeIn, reachOf } from '../io'
import { measuredReach } from '../passes'
import { mapOut, requiredMap, shapeOr } from '../passKit'
import { MapPort } from '../ports'

const corridorStyles = Object.entries(BUILTIN_CORRIDOR_STYLES).map(([id, s]) => ({ id, label: s.label || id }))

export class CorridorCarverNode extends MapNodeDef {
  readonly id = 'corridor_pass'
  readonly label = 'Corridor Carver'
  readonly group = 'Terrain & Hydrology'
  readonly order = 140
  readonly seeded = true
  readonly description = 'Widens and smooths dungeon corridors.'
  readonly extraWidth = rangeIn('extraWidth', 'Widen Corridors', [0, 1], { min: 0, max: 3, step: 1 }, 'Corridors')
  readonly inputs: readonly MapInputSpec[] = [
    requiredMap('dungeon', 'Map', 'The dungeon map whose corridors are reworked.'),
    fieldIn('floor', 'Floor', 'Replaces the map’s floor'),
    this.extraWidth,
    boolIn('smoothCorners', 'Smooth Corners', true, undefined, 'Corridors')
  ]
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'weights',
      id: 'corridorStyles',
      label: 'Corridor Style Mix',
      items: corridorStyles,
      maxWeight: 10,
      default: Object.fromEntries(corridorStyles.map((s) => [s.id, 2])),
      group: 'Corridors'
    }
  ]
  /** Widening reaches as far as its widest Widen, and smoothing one cell more; both are measured as it runs when Widen is wired. */
  reach(params: Record<string, unknown>, wired: (port: string) => boolean): number {
    return wired(this.extraWidth.id) ? 0 : reachOf(params, wired, this.extraWidth) + 1
  }
  readonly passes = measuredReach('extraWidth', (largest) => largest + 1, (io) => this.evaluate(io))

  readonly outputs: readonly MapOutputSpec[] = [new MapPort('dungeon', 'Map + Corridors', { hint: 'The map with its floor widened and smoothed.' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('dungeon')
    if (src?.kind !== 'map') return {}
    const { width: w, height: h } = src.map
    const floorIn = shapeOr(io, 'floor', src.map, w, h)
    if (!floorIn) {
      io.issue('The map has no floor channel; wire Floor')
      return {}
    }
    const floor = binaryOf(floorIn)
    // Cells are kept off the whole map's edge by their place in it, and read only inside the part given.
    const { column, row, whole } = placeOf(io, w, h)
    const inside = (x: number, y: number, edge: number) => column + x >= edge && row + y >= edge && column + x < whole.width - edge && row + y < whole.height - edge
    const extra = Math.max(0, intPickIn(io, 'extraWidth', 0))
    if (extra > 0) {
      const before = new Uint8Array(floor)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!inside(x, y, 1) || !before[y * w + x]) continue
          for (let dy = -extra; dy <= extra; dy++) {
            for (let dx = -extra; dx <= extra; dx++) {
              const nx = x + dx
              const ny = y + dy
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && inside(nx, ny, 2)) floor[ny * w + nx] = 1
            }
          }
        }
      }
    }
    if (numIn(io, 'smoothCorners', 1) > 0) {
      const before = new Uint8Array(floor)
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x
          if (!inside(x, y, 2) || before[idx]) continue
          const n = before[idx - w]
          const s = before[idx + w]
          const e = before[idx + 1]
          const west = before[idx - 1]
          if ((n && e) || (e && s) || (s && west) || (west && n)) floor[idx] = 1
        }
      }
    }
    const out = cloneMap(src.map)
    out.channels.floor = fieldFromBinary(floor)
    return { dungeon: mapOut(out) }
  }
}

registerMapNode(new CorridorCarverNode())
