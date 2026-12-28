import { partyMembers } from '@shared/game/save'
import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'party',
    order: 10,
    describe: () => 'The reader and their party, live where they stand, and the maps they stand on.',
    gather: (reader, into) => {
      for (const who of new Set([reader.reader, ...partyMembers(reader.save)])) {
        const standing = reader.standing(who)
        if (standing) into.knowMap(standing.map)
        into.knowPerson({
          who,
          map: standing?.map ?? null,
          spot: standing ? { layer: standing.layer, at: standing.at } : null,
          region: standing ? reader.regionOf(who) : null,
          state: 'live',
          seenAt: null
        })
      }
    }
  },
  'builtin'
)
