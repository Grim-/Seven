import { RegionCentroids } from '../../mapGen/nodes/io'
import { changeBakedLayer, generatorInput, registerBakeStep, type BakeInput } from '../registry'

/** Per bake, its Landmarks' centroids gathered chunk by chunk. */
const gathered = new WeakMap<BakeInput, RegionCentroids>()

/**
 * The generator's Landmarks, as named spots of the map they were baked into; the map's old ones go. Each chunk adds its
 * own cells of each landmark; once all are baked they are kept with the complete map's outline, in no chunk.
 */
registerBakeStep({
  id: 'landmarks',
  label: 'Landmarks',
  reads: ['generated', 'tiles'],
  makes: ['landmarks'],
  outline: (state) => {
    gathered.set(generatorInput(state), new RegionCentroids())
    return state
  },
  chunk: (state, _layer, chunk) => {
    const { anchors } = chunk.generated().result
    if (!anchors) return
    const part = chunk.generated()
    gathered.get(generatorInput(state))?.add(anchors, { ...chunk.area, column: chunk.area.column - part.column, row: chunk.area.row - part.row }, part)
  },
  finish: (state) => {
    const input = generatorInput(state)
    const centroids = gathered.get(input)?.centroids() ?? []
    gathered.delete(input)
    const landmarks = centroids.map((p) => ({ id: crypto.randomUUID(), name: `Landmark ${p.id}`, column: Math.round(p.x), row: Math.round(p.y) }))
    return changeBakedLayer(state, (layer) => ({ ...layer, landmarks }))
  }
})
