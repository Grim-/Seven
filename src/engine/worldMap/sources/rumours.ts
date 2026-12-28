import { worldEventRumours } from '@shared/game/worldEvents'
import { worldEvents } from '../../worlds/events'
import { knowledgeSources } from '../knowledgeSources'

knowledgeSources.register(
  {
    id: 'rumours',
    order: 60,
    describe: () => 'The world events whose rumours reach where the reader is.',
    gather: (reader, into) => {
      const heard = worldEventRumours(worldEvents.list(reader.world), {
        mapId: reader.standing(reader.reader)?.map ?? null,
        placeKeys: reader.placesOf(reader.reader)
      })
      for (const rumour of heard) into.hearEvent(rumour.eventId)
    }
  },
  'builtin'
)
