import { ADDED_INPUTS_KEY, compAt, gridOf, isGrid, seededUnit, type MapInputSpec, type MapNodeSpec, type GraphNodeIO, type GraphNodeResult, type GraphValue, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'
import { BiomePort, FloatPort, regionsPort } from '../ports'

const BIOME_HINT = 'A Biome (or Tile) it may pick.'
const choiceLabel = (n: number) => `Biome ${n}`

export class RandomizeBiomeNode extends MapNodeDef {
  readonly id = 'randomize_biome'
  readonly label = 'Randomize Biome'
  readonly group = 'Paint & Layer'
  readonly order = 325
  readonly seeded = true
  readonly description =
    'Picks one of the Biomes you give it at random, by its own seed (or the map’s when it has none). With Regions wired (an ID grid: rooms, plates, islands, blended shapes), each region gets its own pick, and Chance is the share of regions given one.'
  readonly inputs: readonly MapInputSpec[] = [
    regionsPort({ optional: true }),
    new FloatPort('chance', 'Chance', { hint: 'With Regions: the share of regions given a Biome, 0–1.', default: 1, span: { min: 0, max: 1, step: 0.05 } }),
    new BiomePort('a', choiceLabel(1), { hint: BIOME_HINT, stored: 'temperate' })
  ]
  readonly variadic: MapNodeSpec['variadic'] = { port: new BiomePort('extra', 'Biome', { hint: BIOME_HINT, stored: 'temperate' }), label: (_index, added) => choiceLabel(added + 2), addLabel: 'Biome' }
  readonly outputs: readonly MapOutputSpec[] = [new BiomePort('out', 'Biome', { hint: 'The Biome it picked, or with Regions a per-cell Biome grid (empty outside regions).' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const added = io.param(ADDED_INPUTS_KEY)
    const ids = ['a', ...(Array.isArray(added) ? added.filter((x): x is string => typeof x === 'string') : [])]
    const choices = ids.map((id) => io.input(id)).filter((v): v is Extract<GraphValue, { kind: 'biome' }> => v?.kind === 'biome')
    if (!choices.length) return {}
    const pickAt = (salt: string) => Math.min(choices.length - 1, Math.floor(seededUnit(io.seed, salt) * choices.length))

    const v = io.input('shapes')
    const regions = v?.kind === 'number' ? v.lanes[0] : undefined
    if (!regions || !isGrid(regions)) return { out: choices[pickAt(`${io.nodeId}:biome`)] }

    const chance = numIn(io, 'chance', 1)
    const { width, height, values } = regions
    const outId = new Float32Array(values.length)
    const outMain = new Float32Array(values.length)
    const picked = new Map<number, number | null>()
    for (let i = 0; i < values.length; i++) {
      const regionId = Math.round(values[i])
      if (regionId <= 0) continue
      let pick = picked.get(regionId)
      if (pick === undefined) {
        pick = seededUnit(io.seed, `${regionId}:chance`) >= chance ? null : pickAt(`${regionId}:biome`)
        picked.set(regionId, pick)
      }
      if (pick === null) continue
      outId[i] = Math.round(compAt(choices[pick].id, i, width))
      outMain[i] = Math.round(compAt(choices[pick].main, i, width))
    }
    return { out: { kind: 'biome', id: gridOf(width, height, outId), main: gridOf(width, height, outMain) } }
  }
}

registerMapNode(new RandomizeBiomeNode())
