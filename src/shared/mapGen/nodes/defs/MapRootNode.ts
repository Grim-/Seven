import { bindBiome, blankMap, compOver, mixSeed, rederiveTiles, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { identityOf, numIn } from '../io'
import { draftDimensions } from '../../boundedCache'
import { BiomePort, FloatPort, IntPort, MapPort, Vec2Port } from '../ports'

export class MapRootNode extends MapNodeDef {
  readonly id = 'root'
  readonly label = 'Map Root'
  readonly group = 'Inputs & Values'
  readonly order = 1
  readonly isEntry = true
  readonly description =
    'The map size, seed, and optional initial conditions (starting Biome/Tile, base height, temperature, moisture, land) every node after it starts from. Runs before everything else.'
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2Port('size', 'Map Size', { hint: 'Width and height in tiles.', default: [200, 200], span: { min: 16, max: 512, step: 8 } }),
    new IntPort('seed', 'Seed', { hint: "Another seed gives another map. 0 keeps the graph's own seed.", default: 0, span: { min: 0, max: 9999, step: 1 } }),
    new BiomePort('biome', 'Base Biome', { hint: 'Optional starting Biome or Tile filling the map.', optional: true, section: 'Initial Conditions' }),
    new FloatPort('land', 'Base Land', { hint: 'Optional starting land mask (0 = sea, 1 = land).', optional: true, span: { min: 0, max: 1, step: 0.05 }, section: 'Initial Conditions' }),
    new FloatPort('height', 'Base Height', { hint: 'Optional starting elevation across the map.', optional: true, span: { min: 0, max: 32, step: 0.5 }, section: 'Initial Conditions' }),
    new FloatPort('temperature', 'Base Temperature', { hint: 'Optional starting temperature (0 = freezing, 1 = scorching).', optional: true, span: { min: 0, max: 1, step: 0.05 }, section: 'Initial Conditions' }),
    new FloatPort('moisture', 'Base Moisture', { hint: 'Optional starting moisture (0 = arid, 1 = wet).', optional: true, span: { min: 0, max: 1, step: 0.05 }, section: 'Initial Conditions' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('out', 'Initial Map', { hint: 'Starting map with size, seed, and initial conditions' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const rawW = Math.max(1, Math.round(numIn(io, 'size', 200, 0)))
    const rawH = Math.max(1, Math.round(numIn(io, 'size', rawW, 1)))
    const { width, height } = io.env.maxSide ? draftDimensions(rawW, rawH, io.env.maxSide) : { width: rawW, height: rawH }
    let map = blankMap(width, height, mixSeed(io.seed, Math.round(numIn(io, 'seed', 0))))

    for (const ch of ['land', 'height', 'temperature', 'moisture'] as const) {
      const v = io.input(ch)
      if (v?.kind === 'number' && v.lanes[0] !== undefined) {
        map.channels[ch] = Float32Array.from(compOver(v.lanes[0], width, height))
        if (!map.primary) map.primary = ch
      }
    }

    const baseBiome = identityOf(io, 'biome')
    if (baseBiome) {
      map = bindBiome(map, baseBiome)
    } else if (Object.keys(map.channels).length > 0) {
      map = rederiveTiles(map)
    }

    return { out: { kind: 'map', map } }
  }

  summarize(_params: Record<string, unknown>, outputs: GraphNodeResult | null): string {
    const out = outputs?.out
    return out?.kind === 'map' ? `${out.map.width}×${out.map.height}` : ''
  }
}

registerMapNode(new MapRootNode())
