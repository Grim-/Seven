import { ExtensionRegistry, type RegisteredExtension } from '../extensions/registry'
import type { MapGraph } from '../mapGraphs'
import type { GeneratedPart, GeneratedSource } from '../mapGen/generatedSource'
import { changeLayer, type MapData, type MapLayerData, type Tileset } from '../maps'
import type { TileArea } from '../mapLayers/collision'
import { collisionLayersIn } from '../mapLayers/collision'
import type { TerrainSource } from '../game/mapTerrain'

/** What a bake is given: the map it writes onto and the generator's result to make it from. */
export interface BakeInput {
  /** The map being baked: a template, or a world's own copy the editor applies a recipe to. */
  map: MapData
  /** The generator's result, read an area at a time. */
  generated: GeneratedSource
  /**
   * The complete map (map layer) to bake into, by id. Left out, the map's only map layer; a map with none gets one
   * named `label`. A map with several must say which.
   */
  into?: string
  /** Names the map layer when the bake has to make one. */
  label: string
  tileset?: Tileset
  generator?: MapGraph
  /** Where the tiles' terrain types come from, for the cells. */
  terrain: TerrainSource
}

/**
 * The parts a bake can be given instead of making them: a generator's result, the map's own tiles, its cells
 * (reviewed before an import), its collision (a result placed over what is there). A step reading one of these runs only when the bake has it.
 */
export const BAKE_GIVEN_PARTS = ['generated', 'tiles', 'cells', 'collision'] as const
export type BakeGivenPart = (typeof BAKE_GIVEN_PARTS)[number]

/**
 * A bake in progress: the map's outline so far (its layers without their chunks), where its tiles' terrain types come from, the complete map (map layer) it bakes
 * (null for every complete map on the map), and for a bake from a generator, its input.
 */
export interface BakeState {
  readonly input: BakeInput | null
  readonly terrain: TerrainSource
  readonly map: MapData
  readonly layerId: string | null
  /**
   * The chunks of the baked complete map a bake remakes; null for all of it. A step whose part is kept by chunk
   * remakes only these.
   */
  readonly only: readonly string[] | null
  /** Whether the baked complete map is made anew: nothing it kept in its own chunks (cells, collision, made map) is kept. */
  readonly fresh: boolean
}

/**
 * One step of baking a map. It says which parts of the map it reads and which it makes; the order of all steps
 * comes from that, so adding a step anywhere is registering it, with no numbers to fight over.
 */
export interface BakeStep extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly reads: readonly string[]
  readonly makes: readonly string[]
  /** How many cells past a chunk it reads the generator's result (`BakeChunk.generated`); left out, none. */
  readonly reach?: number
  /** What the step changes on the map's outline before any chunk is baked; left out, nothing. */
  outline?(state: BakeState): BakeState
  /**
   * Bakes the step's part of one chunk of complete map `layer` (as the outline stands now); left out, none. It may give
   * the outline changed by what it met in the chunk (a collision type, a shape): the chunks after it bake on that.
   */
  chunk?(state: BakeState, layer: MapLayerData, chunk: BakeChunk): BakeState | void
  /** What the step changes on the outline once every chunk of a complete map is baked; left out, nothing. */
  finish?(state: BakeState): BakeState
}

/** One chunk of a complete map being baked, as a step reads and writes it. */
export interface BakeChunk {
  readonly key: string
  /** Its tiles in the complete map, clipped to the map's area. What is kept there is always a whole chunk (`chunkSlot`). */
  readonly area: TileArea
  /** What layer `layer` keeps in this chunk: as this bake made it so far, else as stored (undefined: nothing). */
  part(layer: string): unknown
  /** Sets what layer `layer` keeps in this chunk (null: nothing). */
  put(layer: string, part: unknown): void
  /** For a bake from a generator: its result over this chunk and as far past it as the steps read (`BakeStep.reach`). */
  generated(): GeneratedPart
}

export const bakeStepRegistry = new ExtensionRegistry<BakeStep>('mapBakeSteps')

export function registerBakeStep(step: BakeStep, ownerId?: string | null): () => void {
  return bakeStepRegistry.register(step, ownerId ?? null)
}

/**
 * The steps that run, in order, for a bake given the parts `given`: each after the steps that make what it reads;
 * steps free to run in either order go by id, so the order is always the same. A step making a part the bake was
 * given doesn't run, and neither does one reading a part the bake neither has nor makes. Two steps making one part,
 * a step reading a part no step makes and no bake is given, or steps that wait on each other, are errors.
 */
export function bakeOrder(steps: readonly BakeStep[], given: readonly BakeGivenPart[]): BakeStep[] {
  const maker = new Map<string, BakeStep>()
  for (const step of steps) {
    for (const part of step.makes) {
      const other = maker.get(part)
      if (other) throw new Error(`Bake steps "${other.id}" and "${step.id}" both make ${part}.`)
      maker.set(part, step)
    }
  }
  const givable = new Set<string>(BAKE_GIVEN_PARTS)
  for (const step of steps) {
    for (const part of step.reads) if (!maker.has(part) && !givable.has(part)) throw new Error(`Bake step "${step.id}" reads ${part}, which no step makes.`)
  }
  const has = new Set<string>(given)
  let running = steps.filter((step) => !step.makes.some((part) => has.has(part)))
  for (let dropped = true; dropped; ) {
    const made = new Set(running.flatMap((step) => step.makes))
    const next = running.filter((step) => step.reads.every((part) => has.has(part) || made.has(part)))
    dropped = next.length < running.length
    running = next
  }
  const done = new Set<string>()
  const left = [...running].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const out: BakeStep[] = []
  while (left.length) {
    const next = left.findIndex((step) => step.reads.every((part) => has.has(part) || done.has(maker.get(part)!.id)))
    if (next < 0) throw new Error(`Bake steps ${left.map((s) => `"${s.id}"`).join(', ')} wait on each other.`)
    const [step] = left.splice(next, 1)
    done.add(step.id)
    out.push(step)
  }
  return out
}

/** The generator input of a bake from a generator, for the steps that read `generated`. */
export function generatorInput(state: BakeState): BakeInput {
  if (!state.input) throw new Error(`${state.map.name} is not being baked from a generator.`)
  return state.input
}

/** The map layer a bake from a generator writes into. */
export function bakedLayer(state: BakeState): MapLayerData {
  const layer = state.layerId === null ? null : collisionLayersIn(state.map.layers).find((l) => l.id === state.layerId)
  if (!layer) throw new Error(`The baked map layer is missing from ${state.map.name}.`)
  return layer
}

/** The bake with its map layer changed. */
export function changeBakedLayer(state: BakeState, change: (layer: MapLayerData) => MapLayerData): BakeState {
  const layer = bakedLayer(state)
  const next = change(layer)
  return { ...state, map: { ...state.map, layers: changeLayer(state.map.layers, layer.id, () => next) } }
}

/** The complete map a bake writes into: the one named by id, else the map's only one, else none (a new one is made). */
export function bakeTarget(map: MapData, into: string | undefined): MapLayerData | null {
  const all = collisionLayersIn(map.layers)
  if (into) {
    const named = all.find((l) => l.id === into)
    if (!named) throw new Error(`${map.name} has no map layer "${into}" to generate into.`)
    return named
  }
  if (all.length > 1) throw new Error(`${map.name} holds ${all.length} maps: select the one to generate into.`)
  return all[0] ?? null
}

