import type { MapLayerData } from '../maps'
import type { GeneratedPart } from '../mapGen/generatedSource'
import { generatedParts } from './generatedParts'
import { groundChunks } from '../game/mapTerrain'
import { chunkKeysOver, chunkPart } from '../mapLayers/chunk'
import { collisionLayersIn } from '../mapLayers/collision'
import { mapSpace } from '../mapLayers/completeMap'
import type { MapEdit } from '../mapLayers/heldMap'
import { tileLayersIn } from '../mapLayers/tileLayers'
import type { WorkHandle } from '../work'
import { inBatches } from './batch'
import { outlineCellsEdit } from './heldHost'
import { bakedLayer, bakeOrder, bakeStepRegistry, changeBakedLayer, type BakeChunk, type BakeGivenPart, type BakeState } from './registry'

/**
 * Where a bake reads and writes a map a batch of chunks at a time: the engine's chunk files, or a map held in memory.
 * Only the chunks a batch bakes are held at once.
 */
export interface BakeHost {
  /** Holds chunks `keys` of complete map `layer` and of every layer inside it, before they are baked; left out, they are at hand. */
  hold?(layer: string, keys: readonly string[]): Promise<void>
  /** Lets go of what `hold` held, once its batch is saved. */
  release?(): void
  /** What layer `layer` keeps in each of the held chunks `keys` (none there: left out). */
  read(layer: string, keys: readonly string[]): Record<string, unknown>
  /** The chunks layer `layer` kept when the bake began. */
  kept(layer: string): readonly string[]
  /** Saves one batch: the map's outline (each complete map's cells without their chunks in it) and the chunks baked (null: nothing there now). */
  save(edit: MapEdit): void | Promise<void>
}

/** One batch's chunks, as the steps made them, over what the host holds. */
class BatchParts {
  readonly made: Record<string, Record<string, unknown>> = {}
  private readonly stored = new Map<string, Record<string, unknown>>()

  constructor(
    private readonly host: BakeHost,
    private readonly keys: readonly string[],
    /** Layers made anew: what they kept is never read. */
    private readonly anew: ReadonlySet<string>,
    /** For a bake from a generator, its result over each chunk of the batch (`generatedParts`). */
    private readonly generated: ReadonlyMap<string, GeneratedPart>
  ) {}

  chunk(key: string, layer: MapLayerData): BakeChunk {
    const area = chunkPart(layer.area, key)
    if (!area) throw new Error(`Chunk ${key} lies outside ${layer.name}.`)
    return {
      key,
      area,
      part: (id) => {
        const own = this.made[id]
        if (own && key in own) return own[key] ?? undefined
        if (this.anew.has(id)) return undefined
        let stored = this.stored.get(id)
        if (!stored) this.stored.set(id, (stored = this.host.read(id, this.keys)))
        return stored[key]
      },
      put: (id, part) => {
        ;(this.made[id] ??= {})[key] = part
      },
      generated: () => {
        const part = this.generated.get(key)
        if (!part) throw new Error(`Chunk ${key} of ${layer.name} is not being baked from a generator.`)
        return part
      }
    }
  }
}

/** The areas of chunks `keys` of complete map `layer`, by key. */
const chunkAreas = (layer: MapLayerData, keys: readonly string[]) => new Map(keys.flatMap((key) => {
  const area = chunkPart(layer.area, key)
  return area ? [[key, area] as const] : []
}))

/** The chunks of complete map `layer` a bake of what is already there walks: those it has ground or anything of its own in, however far apart. */
const keptChunks = (state: BakeState, layer: MapLayerData, host: BakeHost): string[] => [
  ...new Set([...groundChunks(mapSpace(state.map, layer.id), (id) => host.kept(id)), ...host.kept(layer.id).filter((key) => chunkPart(layer.area, key))])
]

/** Complete map `layer` as the bake's outline holds it now (steps may have changed it chunk by chunk). */
const layerNow = (state: BakeState, layer: MapLayerData): MapLayerData => collisionLayersIn(state.map.layers).find((l) => l.id === layer.id) ?? layer

/** The ids of the complete map `layer` and of the ground tile layer inside it. */
const ownIds = (layer: MapLayerData) => [layer.id, ...tileLayersIn(layer.layers).slice(0, 1).map((l) => l.id)]

/**
 * Runs a bake a batch of `batch` chunks at a time: every step changes the map's outline, then, for each complete map
 * baked (the one `state.layerId` names, else every one), each batch of its chunks (`state.only`, else all the generator's
 * result covers, else those something is kept in) is held,
 * baked by every step, saved and let go, so memory stays one batch whatever the map's size; once all are, every step
 * finishes the outline, and it is saved. A bake from a generator reads its result a batch at a time too (`generatedParts`). Steps `work` by chunks.
 * Once its signal aborts it stops between batches: the chunks saved are baked and every other one is left as it was;
 * a complete map made anew then loses its made map, which is whole only when every chunk has it. Baking all of a
 * complete map, the chunks it no longer reaches go. Returns the outline as baked.
 */
export async function bakeInBatches(start: BakeState, given: readonly BakeGivenPart[], host: BakeHost, batch: number, work: WorkHandle | null): Promise<BakeState> {
  const steps = bakeOrder(bakeStepRegistry.list(), given)
  const reach = Math.max(0, ...steps.map((step) => step.reach ?? 0))
  let state = start
  for (const step of steps) state = step.outline?.(state) ?? state
  const layers = state.layerId ? [bakedLayer(state)] : collisionLayersIn(state.map.layers)
  const walks = layers.map((layer) => ({ layer, keys: state.only ?? (state.input ? chunkKeysOver(layer.area) : keptChunks(state, layer, host)) }))
  work?.total(walks.reduce((n, walk) => n + walk.keys.length, 0))
  const save = (parts: MapEdit['parts']) => host.save(outlineCellsEdit(state.map, parts))
  let stopped = false
  for (const { layer, keys } of walks) {
    const anew = new Set(state.fresh ? ownIds(layer) : [])
    const written = new Set<string>()
    for (const keysNow of inBatches(keys, batch)) {
      if (work?.signal.aborted) {
        stopped = true
        break
      }
      await host.hold?.(layer.id, keysNow)
      try {
        const generated = state.input ? await generatedParts(state.input.generated, chunkAreas(layer, keysNow), reach) : new Map<string, GeneratedPart>()
        const parts = new BatchParts(host, keysNow, anew, generated)
        for (const key of keysNow) {
          const chunk = parts.chunk(key, layer)
          for (const step of steps) state = step.chunk?.(state, layerNow(state, layer), chunk) ?? state
        }
        for (const id of Object.keys(parts.made)) written.add(id)
        await save(parts.made)
      } finally {
        host.release?.()
      }
      work?.step(keysNow.length)
    }
    if (!stopped) for (const step of steps) state = step.finish?.(state) ?? state
    if (stopped && state.fresh) state = changeBakedLayer(state, ({ made: _made, ...rest }) => rest)
    const walked = new Set(keys)
    const gone = state.only ? {} : Object.fromEntries([...written].map((id) => [id, Object.fromEntries(host.kept(id).filter((key) => !walked.has(key)).map((key) => [key, null]))]))
    await save(gone)
    if (stopped) break
  }
  return state
}
