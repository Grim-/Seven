import { ADDED_INPUTS_KEY, numberValue, seededUnit, type GraphInputSpec, type GraphNodeDef, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { identityOf, numIn } from '../io'

const BIOME_CHOICE: GraphInputSpec = { id: 'a', label: 'Biome A', hint: 'A Biome (or Tile) a shape may be given.', type: { type: 'biome', rank: 'value' }, stored: 'temperate' }
const choiceLabel = (n: number) => `Biome ${String.fromCharCode(65 + n - 1)}`

export class RandomizeBiomeNode extends MapNodeDef {
  readonly id = 'randomize_biome'
  readonly label = 'Randomize Biome'
  readonly group = 'Select'
  readonly order = 325
  readonly seeded = true
  readonly description =
    'Gives each shape of a collection (rooms, islands) that carries the tag one of the wired Biomes at random, by the seed; Chance is how many shapes are given one. The shapes keep their place: Write Shapes puts them and their Biomes onto a Map.'
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'shapes', label: 'Shapes', hint: 'A collection of shapes, e.g. a dungeon’s rooms.', type: { type: 'shapes', rank: 'value' } },
    { id: 'chance', label: 'Chance', hint: 'Share of the shapes given a Biome, 0–1.', type: { type: 'float', rank: 'value' }, default: numberValue('float', [1]), span: { min: 0, max: 1, step: 0.05 } },
    BIOME_CHOICE,
    { ...BIOME_CHOICE, id: 'b', label: choiceLabel(2), stored: 'tundra' }
  ]
  readonly variadic: GraphNodeDef['variadic'] = { port: { type: BIOME_CHOICE.type, stored: 'temperate', hint: BIOME_CHOICE.hint }, label: (n) => choiceLabel(n - 1), addLabel: 'Biome' }
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'tag', label: 'Tag', placeholder: 'any tag', default: '', group: 'Select' }]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Shapes', hint: 'Shapes with Biomes', type: { type: 'shapes', rank: 'value' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('shapes')
    if (v?.kind !== 'shapes') return {}
    const added = io.param(ADDED_INPUTS_KEY)
    const ids = ['a', 'b', ...(Array.isArray(added) ? added.filter((x): x is string => typeof x === 'string') : [])]
    const choices = ids.map((id) => identityOf(io, id)).filter((b): b is { id: number; main: number } => b !== null)
    if (!choices.length) return {}
    const tag = String(io.param('tag') ?? '').trim()
    const chance = numIn(io, 'chance', 1)
    const items = v.shapes.items.map((item) => {
      if ((tag && !item.tags.includes(tag)) || seededUnit(io.seed, `${item.id}:chance`) >= chance) return item
      const pick = choices[Math.min(choices.length - 1, Math.floor(seededUnit(io.seed, `${item.id}:biome`) * choices.length))]
      return { ...item, biome: { ...pick } }
    })
    return { out: { kind: 'shapes', shapes: { ...v.shapes, items } } }
  }
}

registerMapNode(new RandomizeBiomeNode())
