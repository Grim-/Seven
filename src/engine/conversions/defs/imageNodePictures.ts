import '@shared/mapGen'
import { moveImagePictures } from '@shared/mapGen/imagePictures'
import { holderBackup, mapGraphHolders } from '../mapGraphHolders'
import { registerConversion } from '../registry'

/** Every stored map graph with an Image node that keeps its picture as a setting. */
const holders = () => mapGraphHolders().filter((h) => moveImagePictures(h.graph).moved.length > 0)

registerConversion({
  id: 'map-graph-image-pictures-to-inputs',
  domain: 'map-graph-image-pictures',
  title: 'Image nodes take their picture as an input',
  description:
    'An Image node in a map graph used to keep its picture as a setting of its own. The picture is now an input, so an image property can give it. Each picture you picked moves onto that input. Until then those Image nodes have no picture.',
  inspect() {
    const found = holders()
    return found.length ? { affects: found.flatMap((h) => moveImagePictures(h.graph).moved.map((m) => `${h.name}: ${m}`)) } : null
  },
  collectBackup: () => holderBackup(holders()),
  apply() {
    const found = holders()
    let count = 0
    for (const h of found) {
      const { graph, moved } = moveImagePictures(h.graph)
      const written = h.write(graph)
      if (!written || moveImagePictures(written).moved.length) throw new Error(`Could not verify the moved pictures of ${h.name}.`)
      count += moved.length
    }
    return { summary: `Moved ${count} ${count === 1 ? 'picture' : 'pictures'} onto Image inputs in ${found.length} ${found.length === 1 ? 'graph' : 'graphs'}.` }
  }
})
