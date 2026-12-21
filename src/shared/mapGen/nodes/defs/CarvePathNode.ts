import { carvePaths } from 'agent_map_gen'
import { sampleCurve } from '@shared/curves'
import { bindBiome, cloneMap, isGrid, rederiveTiles, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { VfxCurveStop } from '@shared/vfx'
import { fieldValue, gridIn, identityOf, intPickIn, numIn, pickIn, regionCentroids, sizeIn } from '../io'
import { channelOr, mapShape, shapeOr } from '../passKit'
import { BiomePort, BoolPort, FloatPort, MapPort, RangePort } from '../ports'

const DEPTH_PROFILE: VfxCurveStop[] = [
  { t: 0, value: 1 },
  { t: 1, value: 0.2 }
]

export class CarvePathNode extends MapNodeDef {
  readonly id = 'carve_path'
  readonly label = 'Carve Path'
  readonly group = 'Terrain & Hydrology'
  readonly order = 130
  readonly seeded = true
  readonly description =
    'Finds the easiest paths across the map (by Difficulty) and carves them in Fill: the Map with the paths (and a `path` channel), and the Path and Depth on their own. Paths run from Starts to Ends; wire a Landmarks / Regions ID grid to join those points instead (roads).'
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('in', 'Map', { hint: 'Map to carve', optional: true }),
    new BiomePort('fill', 'Fill', { hint: 'Biome or Tile of the path', stored: 'fresh_water' }),
    new FloatPort('cost', 'Difficulty', { hint: 'Higher = harder to cross', optional: true, wireOnly: true }),
    new FloatPort('sources', 'Starts', { hint: 'Where paths may start', optional: true, wireOnly: true }),
    new FloatPort('sinks', 'Ends', { hint: 'Where paths stop', optional: true, wireOnly: true }),
    new FloatPort('prefer', 'Start Preference', { hint: 'Highest starts first', optional: true, wireOnly: true }),
    new FloatPort('points', 'Join Landmarks', { hint: 'ID grid of spots or regions to join instead', optional: true, wireOnly: true }),
    new RangePort('count', 'Paths', { default: [1, 4], span: { min: 0, max: 16, step: 1 }, section: 'Paths' }),
    new FloatPort('spacing', 'Start Spacing', { default: 9, span: { min: 0, max: 64, step: 1 }, section: 'Paths' }),
    new FloatPort('costWeight', 'Cost Weight', { default: 4, span: { min: 0, max: 20, step: 0.5 }, section: 'Route' }),
    new FloatPort('uphill', 'Uphill Penalty', { default: 3, span: { min: 0, max: 10, step: 0.25 }, section: 'Route' }),
    new FloatPort('wander', 'Wander', { default: 0.35, span: { min: 0, max: 1, step: 0.05 }, section: 'Route' }),
    new FloatPort('merge', 'Merge', { default: 0.6, span: { min: 0, max: 1, step: 0.05 }, section: 'Route' }),
    new BoolPort('diagonal', 'Diagonal Steps', { default: true, section: 'Route' }),
    new RangePort('channel', 'Channel Radius', { default: [0.5, 1], span: { min: 0.5, max: 8, step: 0.5 }, section: 'Profile' }),
    new FloatPort('variation', 'Width Variation', { default: 0.3, span: { min: 0, max: 1, step: 0.05 }, section: 'Profile' }),
    new FloatPort('bank', 'Bank', { default: 1.5, span: { min: 0, max: 8, step: 0.5 }, section: 'Profile' })
  ]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'curve', id: 'depth', label: 'Depth (center → edge)', min: 0, max: 1, default: DEPTH_PROFILE, group: 'Profile' }]
  readonly outputs: readonly MapOutputSpec[] = [
    new MapPort('map', 'Map', { hint: 'Map with the paths' }),
    new FloatPort('path', 'Path', { hint: 'Path shape, 0–1' }),
    new FloatPort('depth', 'Depth', { hint: 'Path depth, 0–1' })
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const map = src?.kind === 'map' ? src.map : null
    const { width, height } = sizeIn(io)
    const land = mapShape(map)
    const sinks = gridIn(io, 'sinks', width, height) ?? (land ? land.map((v) => (v < 0.5 ? 1 : 0)) : null)
    const pointsIn = io.input('points')
    const pointsComp = pointsIn?.kind === 'number' ? pointsIn.lanes[0] : undefined
    const points = pointsComp && isGrid(pointsComp) ? regionCentroids(pointsComp).map(({ x, y }) => ({ x, y })) : undefined
    const raw = io.param('depth')
    const curve = Array.isArray(raw) ? (raw as VfxCurveStop[]) : DEPTH_PROFILE
    const { mask, depth } = carvePaths({
      width,
      height,
      seed: io.seed,
      cost: channelOr(io, 'cost', map, 'height', width, height),
      sources: shapeOr(io, 'sources', map, width, height),
      sinks,
      points: points?.length ? points : undefined,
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
