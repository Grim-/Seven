import { BUILTIN_CORRIDOR_STYLES, binaryOf, fieldFromBinary } from 'agent_map_gen'
import { cloneMap, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_TYPE, boolIn, fieldIn, intPickIn, numIn, rangeIn } from '../io'
import { channelOr, mapOut, requiredMap } from '../passKit'

const corridorStyles = Object.entries(BUILTIN_CORRIDOR_STYLES).map(([id, s]) => ({ id, label: s.label || id }))

export class CorridorCarverNode extends MapNodeDef {
  readonly id = 'corridor_pass'
  readonly label = 'Corridor Carver'
  readonly group = 'Modifiers'
  readonly order = 140
  readonly seeded = true
  readonly description = 'Widens and smooths dungeon corridors.'
  readonly inputs: readonly GraphInputSpec[] = [
    requiredMap('dungeon', 'Map', 'The dungeon map whose corridors are reworked.'),
    fieldIn('floor', 'Floor', 'Replaces the map’s floor'),
    rangeIn('extraWidth', 'Widen Corridors', [0, 1], { min: 0, max: 3, step: 1 }, 'Corridors'),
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
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'dungeon', label: 'Map + Corridors', hint: 'The map with its floor widened and smoothed.', type: MAP_TYPE }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('dungeon')
    if (src?.kind !== 'map') return {}
    const { width: w, height: h } = src.map
    const floorIn = channelOr(io, 'floor', src.map, 'floor', w, h)
    if (!floorIn) {
      io.issue('The map has no floor channel; wire Floor')
      return {}
    }
    const floor = binaryOf(floorIn)
    const extra = Math.max(0, intPickIn(io, 'extraWidth', 0))
    if (extra > 0) {
      const before = new Uint8Array(floor)
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          if (!before[y * w + x]) continue
          for (let dy = -extra; dy <= extra; dy++) {
            for (let dx = -extra; dx <= extra; dx++) {
              const nx = x + dx
              const ny = y + dy
              if (nx > 1 && ny > 1 && nx < w - 2 && ny < h - 2) floor[ny * w + nx] = 1
            }
          }
        }
      }
    }
    if (numIn(io, 'smoothCorners', 1) > 0) {
      const before = new Uint8Array(floor)
      for (let y = 2; y < h - 2; y++) {
        for (let x = 2; x < w - 2; x++) {
          const idx = y * w + x
          if (before[idx]) continue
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
