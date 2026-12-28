import { stampPaths } from 'agent_map_gen'
import { sampleCurve } from '@shared/curves'
import { bindBiome, cloneMap, partOfIo, rederiveTiles, type GraphNodeIO, type GraphNodePasses, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { VfxCurveStop } from '@shared/vfx'
import { gatherPaths } from '../carve'
import { fieldValue, identityOf, intPickIn, numIn, pickIn } from '../io'
import { BoolPort, FloatPort, MapPort, RangePort, fillPort, mapInPort } from '../ports'

const DEPTH_PROFILE: VfxCurveStop[] = [
  { t: 0, value: 1 },
  { t: 1, value: 0.2 }
]

export class CarvePathNode extends MapPassesNodeDef {
  readonly id = 'carve_path'
  readonly label = 'Carve Path'
  readonly group = 'Terrain & Hydrology'
  readonly order = 130
  readonly seeded = true
  readonly description =
    'Finds the easiest paths across the map (by Difficulty) and carves them in Fill: the Map with the paths (and a `path` channel), and the Path and Depth on their own. Paths run from Starts to Ends; wire a Landmarks / Regions ID grid to join those points instead (roads).'
  readonly inputs: readonly MapInputSpec[] = [
    mapInPort({ optional: true }),
    fillPort(),
    new FloatPort('cost', 'Difficulty', { hint: 'Higher = harder to cross', optional: true, wireOnly: true }),
    new FloatPort('sources', 'Starts', { hint: 'Where paths may start', optional: true, wireOnly: true }),
    new FloatPort('sinks', 'Ends', { hint: 'Where paths stop', optional: true, wireOnly: true }),
    new FloatPort('prefer', 'Start Preference', { hint: 'Highest starts first', optional: true, wireOnly: true }),
    new FloatPort('points', 'Join Landmarks', { hint: 'ID grid of spots or regions to join instead', optional: true, wireOnly: true }),
    new RangePort('count', 'Paths', { default: [1, 4], span: { min: 0, max: 16, step: 1 }, section: 'Paths', common: true }),
    new FloatPort('spacing', 'Start Spacing', { default: 9, span: { min: 0, max: 64, step: 1 }, section: 'Paths' }),
    new FloatPort('costWeight', 'Cost Weight', { default: 4, span: { min: 0, max: 20, step: 0.5 }, section: 'Route' }),
    new FloatPort('uphill', 'Uphill Penalty', { default: 3, span: { min: 0, max: 10, step: 0.25 }, section: 'Route' }),
    new FloatPort('wander', 'Wander', { default: 0.35, common: true, span: { min: 0, max: 1, step: 0.05 }, section: 'Route' }),
    new FloatPort('merge', 'Merge', { default: 0.6, common: true, span: { min: 0, max: 1, step: 0.05 }, section: 'Route' }),
    new BoolPort('diagonal', 'Diagonal Steps', { default: true, section: 'Route' }),
    new RangePort('channel', 'Channel Radius', { default: [0.5, 1], common: true, span: { min: 0.5, max: 8, step: 0.5 }, section: 'Profile' }),
    new FloatPort('variation', 'Width Variation', { default: 0.3, span: { min: 0, max: 1, step: 0.05 }, section: 'Profile' }),
    new FloatPort('bank', 'Bank', { default: 1.5, common: true, span: { min: 0, max: 8, step: 0.5 }, section: 'Profile' })
  ]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'curve', id: 'depth', label: 'Depth (center → edge)', min: 0, max: 1, default: DEPTH_PROFILE, group: 'Profile' }]
  readonly outputs: readonly MapOutputSpec[] = [
    new MapPort('map', 'Map', { hint: 'Map with the paths' }),
    new FloatPort('path', 'Path', { hint: 'Path shape, 0–1' }),
    new FloatPort('depth', 'Depth', { hint: 'Path depth, 0–1' })
  ]

  /** Paths are found from their starts to wherever they end, however far: they are found over all of the map, its ground read a chunk at a time. */
  readonly passes: GraphNodePasses<GraphNodeIO, number[][]> = {
    gather: (io, read) =>
      gatherPaths(read, io.extent, {
        seed: io.seed,
        count: intPickIn(io, 'count', 3),
        spacing: numIn(io, 'spacing', 9),
        costWeight: Math.max(0, numIn(io, 'costWeight', 4)),
        uphill: Math.max(0, numIn(io, 'uphill', 3)),
        wander: Math.max(0, numIn(io, 'wander', 0.35)),
        merge: Math.min(1, Math.max(0, numIn(io, 'merge', 0.6))),
        diagonal: numIn(io, 'diagonal', 1) > 0
      }),
    give: (io, paths) => {
      const raw = io.param('depth')
      const curve = Array.isArray(raw) ? (raw as VfxCurveStop[]) : DEPTH_PROFILE
      const { mask, depth } = stampPaths({
        paths,
        width: io.extent.width,
        height: io.extent.height,
        area: partOfIo(io),
        seed: io.seed,
        channel: pickIn(io, 'channel', 1),
        variation: numIn(io, 'variation', 0.3),
        bank: numIn(io, 'bank', 1.5),
        depthAt: (t: number) => sampleCurve(curve, t, 1 - t)
      })
      const outputs: GraphNodeResult = { path: fieldValue(io.width, io.height, mask), depth: fieldValue(io.width, io.height, depth) }
      const src = io.input('in')
      if (src?.kind === 'map' && src.map.width === io.width && src.map.height === io.height) {
        const out = cloneMap(src.map)
        out.channels.path = mask
        const fill = identityOf(io, 'fill')
        outputs.map = { kind: 'map', map: fill ? bindBiome(out, fill, (i) => mask[i] >= 0.5) : rederiveTiles(out) }
      }
      return outputs
    }
  }
}

registerMapNode(new CarvePathNode())
