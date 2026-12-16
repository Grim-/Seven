import { carvePaths } from 'agent_map_gen'
import { sampleCurve } from '@shared/curves'
import { bindBiome, cloneMap, rederiveTiles, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { VfxCurveStop } from '@shared/vfx'
import { MAP_INPUT, MAP_TYPE, boolIn, fieldIn, fieldValue, floatIn, gridIn, identityIn, identityOf, intPickIn, numIn, pickIn, rangeIn, sizeIn } from '../io'
import { FIELD, channelOr } from '../passKit'

const DEPTH_PROFILE: VfxCurveStop[] = [
  { t: 0, value: 1 },
  { t: 1, value: 0.2 }
]

export class CarvePathNode extends MapNodeDef {
  readonly id = 'carve_path'
  readonly label = 'Carve Path'
  readonly group = 'Modifiers'
  readonly order = 130
  readonly seeded = true
  readonly description =
    'Finds the easiest paths across the map (by Difficulty) and carves them in Fill: the Map with the paths (and a `path` channel), and the Path and Depth on their own. Paths run from Starts to Ends; wire Landmarks to join those points instead (roads).'
  readonly inputs: readonly GraphInputSpec[] = [
    { ...MAP_INPUT, hint: 'Map to carve' },
    identityIn('fill', 'Fill', 'Biome or Tile of the path', 'fresh_water'),
    fieldIn('cost', 'Difficulty', 'Higher = harder to cross'),
    fieldIn('sources', 'Starts', 'Where paths may start'),
    fieldIn('sinks', 'Ends', 'Where paths stop'),
    fieldIn('prefer', 'Start Preference', 'Highest starts first'),
    { id: 'points', label: 'Join Landmarks', hint: 'Join these shapes instead', type: { type: 'shapes', rank: 'value' }, optional: true },
    rangeIn('count', 'Paths', [1, 4], { min: 0, max: 16, step: 1 }, 'Paths'),
    floatIn('spacing', 'Start Spacing', 9, { min: 0, max: 64, step: 1 }, undefined, 'Paths'),
    floatIn('costWeight', 'Cost Weight', 4, { min: 0, max: 20, step: 0.5 }, undefined, 'Route'),
    floatIn('uphill', 'Uphill Penalty', 3, { min: 0, max: 10, step: 0.25 }, undefined, 'Route'),
    floatIn('wander', 'Wander', 0.35, { min: 0, max: 1, step: 0.05 }, undefined, 'Route'),
    floatIn('merge', 'Merge', 0.6, { min: 0, max: 1, step: 0.05 }, undefined, 'Route'),
    boolIn('diagonal', 'Diagonal Steps', true, undefined, 'Route'),
    rangeIn('channel', 'Channel Radius', [0.5, 1], { min: 0.5, max: 8, step: 0.5 }, 'Profile'),
    floatIn('variation', 'Width Variation', 0.3, { min: 0, max: 1, step: 0.05 }, undefined, 'Profile'),
    floatIn('bank', 'Bank', 1.5, { min: 0, max: 8, step: 0.5 }, undefined, 'Profile')
  ]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'curve', id: 'depth', label: 'Depth (center → edge)', min: 0, max: 1, default: DEPTH_PROFILE, group: 'Profile' }]
  readonly outputs: readonly GraphOutputSpec[] = [
    { id: 'map', label: 'Map', hint: 'Map with the paths', type: MAP_TYPE },
    { id: 'path', label: 'Path', hint: 'Path shape, 0–1', type: FIELD },
    { id: 'depth', label: 'Depth', hint: 'Path depth, 0–1', type: FIELD }
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const map = src?.kind === 'map' ? src.map : null
    const { width, height } = sizeIn(io)
    const land = map?.channels.land
    const sinks = gridIn(io, 'sinks', width, height) ?? (land ? land.map((v) => (v < 0.5 ? 1 : 0)) : null)
    const points = io.input('points')
    const raw = io.param('depth')
    const curve = Array.isArray(raw) ? (raw as VfxCurveStop[]) : DEPTH_PROFILE
    const { mask, depth } = carvePaths({
      width,
      height,
      seed: io.seed,
      cost: channelOr(io, 'cost', map, 'height', width, height),
      sources: channelOr(io, 'sources', map, 'land', width, height),
      sinks,
      points: points?.kind === 'shapes' ? points.shapes.items.map((s) => s.center ?? { x: s.bounds.x + s.bounds.width / 2, y: s.bounds.y + s.bounds.height / 2 }) : undefined,
      count: intPickIn(io, 'count', 3),
      prefer: gridIn(io, 'prefer', width, height),
      spacing: numIn(io, 'spacing', 9),
      costWeight: numIn(io, 'costWeight', 4),
      uphill: numIn(io, 'uphill', 3),
      wander: numIn(io, 'wander', 0.35),
      merge: numIn(io, 'merge', 0.6),
      diagonal: numIn(io, 'diagonal', 1) > 0,
      channel: pickIn(io, 'channel', 1),
      variation: numIn(io, 'variation', 0.3),
      bank: numIn(io, 'bank', 1.5),
      depthAt: (t: number) => sampleCurve(curve, t, 1 - t)
    })
    const outputs: GraphNodeResult = { path: fieldValue(width, height, mask), depth: fieldValue(width, height, depth) }
    if (map && map.width === width && map.height === height) {
      const out = cloneMap(map)
      out.channels.path = mask
      const fill = identityOf(io, 'fill')
      outputs.map = { kind: 'map', map: fill ? bindBiome(out, fill, (i) => mask[i] >= 0.5) : rederiveTiles(out) }
    }
    return outputs
  }
}

registerMapNode(new CarvePathNode())
