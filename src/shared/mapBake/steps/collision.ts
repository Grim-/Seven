import { materialOfCode } from '../../extensions/mapGen/materials'
import { COLLISION_CHUNK, chunkSlot } from '../../mapLayers/chunk'
import { withCompletePart } from '../../mapLayers/storedChunks'
import { changeBakedLayer, registerBakeStep } from '../registry'

/**
 * Each square's collision from its material, painted a chunk at a time; squares whose material names none are left to
 * the tile. The complete map's collision types keep their numbers and gain those the result's materials name, in the
 * order the chunks first meet them, so chunks not baked yet still read as they did.
 */
registerBakeStep({
  id: 'collision',
  label: 'Collision',
  reads: ['generated', 'tiles'],
  makes: ['collision'],
  outline: (state) => changeBakedLayer(state, (layer) => ({ ...layer, collision: { types: [...layer.collision.types], chunks: {} } })),
  chunk: (state, layer, chunk) => {
    const part = chunk.generated()
    const { map } = part.result
    const types = [...layer.collision.types]
    const { column, row, columns, rows } = chunk.area
    const paint = new Array<number>(COLLISION_CHUNK * COLLISION_CHUNK).fill(0)
    let any = false
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const type = materialOfCode(map.tiles[(row - part.row + r) * map.width + column - part.column + c])?.collision
        if (!type) continue
        let n = types.indexOf(type)
        if (n < 0) n = types.push(type) - 1
        paint[chunkSlot(column + c, row + r)] = n + 1
        any = true
      }
    }
    chunk.put(layer.id, withCompletePart(chunk.part(layer.id), 'collision', any ? paint : null))
    if (types.length === layer.collision.types.length) return
    return changeBakedLayer(state, (l) => ({ ...l, collision: { ...l.collision, types } }))
  }
})
