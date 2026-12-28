import { chunkedMapTerrain, terrainLayers } from '../../game/mapTerrain'
import { generateSubdivision } from '../../game/subdivision'
import { collisionLayersIn } from '../../mapLayers/collision'
import { mapSpace, withMapCells } from '../../mapLayers/completeMap'
import { withCompletePart } from '../../mapLayers/storedChunks'
import { bakedLayer, registerBakeStep, type BakeState } from '../registry'

/** The complete maps a bake makes cells for: the one being baked into, else every complete map on the map. */
const baking = (state: BakeState) => (state.layerId ? [bakedLayer(state)] : collisionLayersIn(state.map.layers))

/** Each complete map's cells from its own tiles, a chunk at a time: no cell crosses a chunk line, so each chunk's come from its tiles alone. */
registerBakeStep({
  id: 'cells',
  label: 'Cells',
  reads: ['tiles'],
  makes: ['cells'],
  outline: (state) => {
    let map = state.map
    for (const layer of baking(state)) {
      const { chunks: _none, ...header } = generateSubdivision(mapSpace(map, layer.id), state.terrain, [], null)
      const old = state.only ? layer.cells : undefined
      if (old && (old.parameters.chunkWidth !== header.parameters.chunkWidth || old.parameters.chunkHeight !== header.parameters.chunkHeight)) {
        throw new Error("The map's tile size changed since its cells were made: regenerate the whole map.")
      }
      // Remaking some chunks keeps the cells of the rest, so they keep how they are laid out.
      const cells = old ? { ...old, parameters: { ...old.parameters, spacing: Math.min(old.parameters.spacing, header.parameters.spacing) } } : { ...header, chunks: {} }
      map = withMapCells(map, layer.id, cells)
    }
    return { ...state, map }
  },
  chunk: (state, layer, chunk) => {
    const view = mapSpace(state.map, layer.id)
    const grounds = new Set(terrainLayers(view).map((l) => l.id))
    const terrain = chunkedMapTerrain(view, state.terrain, {
      keys: (id) => (grounds.has(id) && Array.isArray(chunk.part(id)) ? [chunk.key] : []),
      read: (want) => Object.fromEntries(Object.entries(want).map(([id, keys]) => [id, Object.fromEntries(keys.map((key) => [key, chunk.part(id)]))]))
    })
    const cells = generateSubdivision(view, state.terrain, [chunk.key], terrain).chunks[chunk.key]
    chunk.put(layer.id, withCompletePart(chunk.part(layer.id), 'cells', cells?.cells.length ? cells : null))
  }
})
