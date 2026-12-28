import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'found',
    order: 20,
    describe: () => 'The regions the reader has entered, ground and all, and the maps they lie on.',
    gather: (reader, into) => {
      const found = new Set(reader.save.characters[reader.reader]?.found ?? [])
      for (const key of found) into.knowRegion(key, true)
      for (const use of reader.uses) if (Object.values(use.cellRegions ?? {}).some((region) => found.has(region))) into.knowMap(use.map)
    }
  },
  'builtin'
)
