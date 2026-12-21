import { ADDED_INPUTS_KEY, compAt, gridOf, isGrid, seededUnit, type MapInputSpec, type MapNodeSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { identityOf, numIn } from '../io'
import { BiomePort, FloatPort } from '../ports'

const BIOME_HINT = 'A Biome (or Tile) a region may be given.'
const choiceLabel = (n: number) => `Biome ${String.fromCharCode(65 + n - 1)}`
const BIOME_CHOICE = new BiomePort('a', 'Biome A', { hint: BIOME_HINT, stored: 'temperate' })

export class RandomizeBiomeNode extends MapNodeDef {
  readonly id = 'randomize_biome'
  readonly label = 'Randomize Biome'
  readonly group = 'Paint & Layer'
  readonly order = 325
  readonly seeded = true
  readonly description =
    'Gives each non-zero region ID in an ID grid (rooms, plates, islands) one of the wired Biomes at random by the seed; Chance is the share of regions given one. Wire the result directly into a Map’s biome socket.'
  readonly inputs: readonly MapInputSpec[] = [
    new FloatPort('shapes', 'Regions', { hint: 'ID grid (0 = empty, non-zero = region ID).' }),
    new FloatPort('chance', 'Chance', { hint: 'Share of regions given a Biome, 0–1.', default: 1, span: { min: 0, max: 1, step: 0.05 } }),
    BIOME_CHOICE,
    new BiomePort('b', choiceLabel(2), { hint: BIOME_HINT, stored: 'tundra' })
  ]
  readonly variadic: MapNodeSpec['variadic'] = { port: new BiomePort('extra', 'Biome', { hint: BIOME_HINT, stored: 'temperate' }), label: (n) => choiceLabel(n - 1), addLabel: 'Biome' }
  readonly outputs: readonly MapOutputSpec[] = [new BiomePort('out', 'Biomes', { hint: 'Per-cell Biome grid (empty where region ID is 0).' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('shapes')
    const comp = v?.kind === 'number' ? v.lanes[0] : undefined
    if (!comp || !isGrid(comp)) return {}
    const added = io.param(ADDED_INPUTS_KEY)
    const ids = ['a', 'b', ...(Array.isArray(added) ? added.filter((x): x is string => typeof x === 'string') : [])]
    const choices = ids
      .map((id) => identityOf(io, id))
      .filter((b): b is NonNullable<typeof b> => b !== null)
      .map((b) => ({ id: Math.round(compAt(b.id, 0, 1)), main: Math.round(compAt(b.main, 0, 1)) }))
    if (!choices.length) return {}
    const chance = numIn(io, 'chance', 1)
    const { width, height, values } = comp
    const outId = new Float32Array(values.length)
    const outMain = new Float32Array(values.length)
    const picked = new Map<number, { id: number; main: number } | null>()
    for (let i = 0; i < values.length; i++) {
      const regionId = Math.round(values[i])
      if (regionId <= 0) continue
      let pick = picked.get(regionId)
      if (pick === undefined) {
        pick =
          seededUnit(io.seed, `${regionId}:chance`) >= chance
            ? null
            : choices[Math.min(choices.length - 1, Math.floor(seededUnit(io.seed, `${regionId}:biome`) * choices.length))]
        picked.set(regionId, pick)
      }
      if (!pick) continue
      outId[i] = pick.id
      outMain[i] = pick.main
    }
    return { out: { kind: 'biome', id: gridOf(width, height, outId), main: gridOf(width, height, outMain) } }
  }
}

registerMapNode(new RandomizeBiomeNode())
