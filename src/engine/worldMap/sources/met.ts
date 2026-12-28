import { parseLinkRef } from '@shared/relationships'
import { findSheet } from '../../library/sheets'
import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'met',
    order: 40,
    describe: () => 'The people of this world the reader has a relationship with, without knowing where they are.',
    gather: (reader, into) => {
      for (const relationship of reader.sheet?.relationships ?? []) {
        const link = relationship.ref ? parseLinkRef(relationship.ref) : null
        const who = link ? findSheet(link.id, reader.world) : null
        if (!who || who === reader.reader) continue
        if (!reader.save.characters[who] && !reader.standing(who)) continue
        into.knowPerson({ who, map: null, spot: null, region: null, state: 'lastSeen', seenAt: null })
      }
    }
  },
  'builtin'
)
