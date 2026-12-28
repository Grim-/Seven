import { TILE_READ_REACH } from 'agent_map_gen'
import { GENERATED_CELL, groundTilesIn } from '../../mapGen/writeMap'
import { ANY_ZOOM, changeLayer, type TileLayerData } from '../../maps'
import { areaFrom0 } from '../../mapLayers/area'
import { COLLISION_CHUNK, chunkSlot } from '../../mapLayers/chunk'
import { tileLayersIn } from '../../mapLayers/tileLayers'
import { changeBakedLayer, generatorInput, registerBakeStep } from '../registry'

/** The generator's Map drawn as the complete map's ground tiles, each chunk from the Map there and as far past it as its blends reach. */
registerBakeStep({
  id: 'tiles',
  label: 'Tiles',
  reads: ['generated'],
  makes: ['tiles'],
  reach: TILE_READ_REACH,
  outline: (state) => {
    const { generated, tileset, generator } = generatorInput(state)
    const { width, height } = generated
    const baked = changeBakedLayer(state, (layer) => {
      const old = tileLayersIn(layer.layers)[0]
      const ground: TileLayerData = {
        id: old?.id ?? crypto.randomUUID(),
        kind: 'tiles',
        name: old?.name ?? 'Ground',
        visible: old?.visible ?? true,
        opacity: old?.opacity ?? 1,
        offset: { x: 0, y: 0 },
        zoom: ANY_ZOOM,
        chunks: {}
      }
      return { ...layer, area: areaFrom0(width, height), layers: old ? changeLayer(layer.layers, old.id, () => ground) : [...layer.layers, ground] }
    })
    const map = baked.map
    return {
      ...baked,
      map: {
        ...map,
        size: { w: width * GENERATED_CELL, h: height * GENERATED_CELL },
        tile: { w: GENERATED_CELL, h: GENERATED_CELL },
        tilesets: tileset && !map.tilesets.some((t) => t.id === tileset.id) ? [...map.tilesets, tileset] : map.tilesets,
        ...(generator ? { generator } : {})
      }
    }
  },
  chunk: (state, layer, chunk) => {
    const ground = tileLayersIn(layer.layers)[0]
    const { generated, tileset } = generatorInput(state)
    const part = chunk.generated()
    const draw = groundTilesIn({ map: part.result.map, terrains: generated.terrains, goBetween: generated.goBetween }, tileset && state.terrain.atlas(tileset.image), part)
    const { column, row, columns, rows } = chunk.area
    const drawn = draw({ column: column - part.column, row: row - part.row, columns, rows }).groundTiles
    const tiles = new Array<number>(COLLISION_CHUNK * COLLISION_CHUNK).fill(0)
    for (let i = 0; i < drawn.length; i++) tiles[chunkSlot(column + (i % columns), row + Math.floor(i / columns))] = drawn[i]
    chunk.put(ground.id, tiles.some(Boolean) ? tiles : null)
  }
})
