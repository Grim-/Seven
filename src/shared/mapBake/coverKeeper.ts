import { changeLayer, type MapData, type MapLayerData } from '../maps'
import type { GeneratedPart } from '../mapGen/generatedSource'
import { areaFrom0 } from '../mapLayers/area'
import { chunkPart } from '../mapLayers/chunk'
import type { MapEdit } from '../mapLayers/heldMap'
import { outlineCellsEdit, withCellHeaders } from './heldHost'
import { bakedLayer, bakeOrder, bakeStepRegistry, generatorInput, type BakeInput, type BakeState, type BakeStep } from './registry'

/**
 * What a complete map keeps of a generator's result that is its land from 0,0 on, besides the tiles, collision and cells already
 * placed: what the result made, its landmarks, and whatever else a bake step makes from it, each batch of chunks as it is
 * placed. The map is placed into without these (`outline`), and they are put in each edit as it is saved.
 */
export class CoverKeeper {
  private readonly steps: readonly BakeStep[] = bakeOrder(bakeStepRegistry.list(), ['generated', 'tiles', 'collision', 'cells'])
  private state: BakeState

  constructor(input: BakeInput, private readonly layerId: string) {
    this.state = { input, terrain: input.terrain, map: input.map, layerId, only: null, fresh: true }
    for (const step of this.steps) this.state = step.outline?.(this.state) ?? this.state
    this.outline = this.state.map
  }

  /** The map's outline without what the steps keep: what the result is placed into. */
  readonly outline: MapData

  /** The edit saving a batch of chunks `keys` just placed, with what the steps make of the result there in it. */
  keep(edit: MapEdit, keys: readonly string[], parts: ReadonlyMap<string, GeneratedPart>): MapEdit {
    const made: MapEdit['parts'] = Object.fromEntries(Object.entries(edit.parts).map(([id, chunks]) => [id, { ...chunks }]))
    this.follow(withCellHeaders(edit.map, edit.cells))
    const { width, height } = generatorInput(this.state).generated
    for (const key of keys) {
      // Only where the result lies: the complete map can reach further.
      const area = chunkPart(areaFrom0(width, height), key)
      const generated = parts.get(key)
      if (!area || !generated) continue
      const chunk = {
        key,
        area,
        part: (id: string) => made[id]?.[key] ?? undefined,
        put: (id: string, part: unknown) => void ((made[id] ??= {})[key] = part),
        generated: () => generated
      }
      for (const step of this.steps) this.state = step.chunk?.(this.state, bakedLayer(this.state), chunk) ?? this.state
    }
    return outlineCellsEdit(this.state.map, made)
  }

  /** The outline once every chunk is placed: what the steps kept, whole. */
  finish(): MapData {
    for (const step of this.steps) this.state = step.finish?.(this.state) ?? this.state
    return this.state.map
  }

  /** Goes on from `map` (the outline as placed into so far), keeping what the steps have put in the complete map's outline. */
  private follow(map: MapData): void {
    const { made } = bakedLayer(this.state)
    this.state = { ...this.state, map: made ? { ...map, layers: changeLayer(map.layers, this.layerId, (l) => ({ ...(l as MapLayerData), made })) } : map }
  }
}
