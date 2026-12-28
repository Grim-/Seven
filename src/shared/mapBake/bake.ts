import type { MapSubdivision } from '../game/geography'
import type { TerrainSource } from '../game/mapTerrain'
import { changeLayer, type MapData, type MapLayerData } from '../maps'
import { areaFrom0, checkArea } from '../mapLayers/area'
import { completeMapLayer, completeMapOf } from '../mapLayers/completeMap'
import { tileLayersIn } from '../mapLayers/tileLayers'
import { BAKE_BATCH_MAX } from './batch'
import { HeldBakeHost } from './heldHost'
import { bakedLayer, bakeTarget, type BakeGivenPart, type BakeInput, type BakeState } from './registry'
import { bakeInBatches } from './runner'

/** Bakes the parts a map held whole doesn't have from the parts it does, a batch of chunks at a time (`bakeInBatches`). */
async function bakeHeld(map: MapData, state: Omit<BakeState, 'map'>, given: readonly BakeGivenPart[]): Promise<MapData> {
  const host = new HeldBakeHost(map)
  await bakeInBatches({ ...state, map: host.outline }, given, host, BAKE_BATCH_MAX, null)
  return host.map()
}

/**
 * Bakes the parts a map doesn't have from the parts it does (`has`, never `generated`): an imported map's cells from
 * its tiles, or a map's cells made again. Its tiles and collision are left as they are. With `layer`, only that
 * complete map is baked, and with `only` just those of its chunks; else every complete map on the map.
 */
export function bakeFrom(map: MapData, terrain: TerrainSource, has: readonly Exclude<BakeGivenPart, 'generated'>[], layer: string | null = null, only: readonly string[] | null = null): Promise<MapData> {
  if (layer) completeMapOf(map, layer)
  else if (only) throw new Error('Baking part of a map needs the complete map it is part of.')
  return bakeHeld(map, { input: null, terrain, layerId: layer, only, fresh: false }, has)
}

/**
 * One complete map's cells, baked from its tiles: what making them, or making them again, starts from. With `only`,
 * just those chunks are made again and every other cell is kept as it is.
 */
export async function bakeCells(map: MapData, layer: string, terrain: TerrainSource, only: readonly string[] | null = null): Promise<MapSubdivision> {
  const cells = completeMapOf(await bakeFrom(map, terrain, ['tiles'], layer, only), layer).cells
  if (!cells || !Object.keys(cells.chunks).length) throw new Error(`Baking ${map.name} made no cells: it has no terrain to make them from.`)
  return cells
}

/**
 * The bake of a generator's result into a complete map, before any chunk is baked: the map with that complete map
 * (made, if it has none) sized to the result and made anew, and the state its steps run from.
 */
export function generatorBake(input: BakeInput): BakeState {
  const { map: draft, generated, label } = input
  const old = bakeTarget(draft, input.into)
  const area = areaFrom0(generated.width, generated.height)
  checkArea(area, label)
  const layer: MapLayerData = { ...(old ?? completeMapLayer(label, generated.width, generated.height)), area }
  const layers = old ? changeLayer(draft.layers, layer.id, () => layer) : [layer, ...draft.layers]
  return { input, terrain: input.terrain, map: { ...draft, layers }, layerId: layer.id, only: null, fresh: true }
}

/** Bakes a generator's result into a complete map of a map held whole, through every registered step, in order. */
export async function bakeMap(input: BakeInput): Promise<{ map: MapData; groundId: string }> {
  const start = generatorBake(input)
  const host = new HeldBakeHost(start.map)
  const baked = await bakeInBatches({ ...start, map: host.outline }, ['generated'], host, BAKE_BATCH_MAX, null)
  const ground = tileLayersIn(bakedLayer(baked).layers)[0]
  if (!ground) throw new Error(`Baking ${input.map.name} made no ground tiles.`)
  return { map: host.map(), groundId: ground.id }
}
