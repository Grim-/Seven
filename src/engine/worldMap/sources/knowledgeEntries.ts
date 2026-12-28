import { stripRef } from '@shared/ids'
import { referencesIn } from '@shared/text'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY } from '@shared/world'
import { knownBy } from '../../worlds/knowledge'
import { worlds } from '../../worlds/store'
import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'knowledgeEntries',
    order: 50,
    describe: () => 'The places and regions linked from the knowledge the reader holds: regions by their borders and name, on maps they then know of.',
    gather: (reader, into) => {
      if (!reader.sheet) return
      const known = knownBy(reader.sheet, [reader.world])
      if (!known.length) return
      const regions = new Map<string, { key: string; maps: string[] }>()
      for (const use of reader.uses) {
        for (const key of new Set(Object.values(use.cellRegions ?? {}))) {
          const ref = `${reader.world}/${REGION_TYPE_KEY}/${key}`
          const had = regions.get(ref)
          regions.set(ref, { key, maps: [...(had?.maps ?? []), use.map] })
        }
      }
      const places = new Map(Object.keys(worlds.entities(reader.world, PLACE_TYPE_KEY, false)).map((key) => [`${reader.world}/${PLACE_TYPE_KEY}/${key}`, key]))
      for (const item of known) {
        for (const link of referencesIn(item.text)) {
          const ref = stripRef(link.ref)
          const region = regions.get(ref)
          if (region) {
            into.knowRegion(region.key)
            for (const map of region.maps) into.knowMap(map)
          }
          const place = places.get(ref)
          if (place) into.knowPlace(place)
        }
      }
    }
  },
  'builtin'
)
