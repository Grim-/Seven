import { allEntityTags } from '@shared/game/components'
import { BoardThings } from '../../things'
import { logicTagReaderRegistry } from '../registry'

logicTagReaderRegistry.register(
  {
    id: 'entity',
    read: (id, { worldId }) => {
      const thing = new BoardThings(worldId).find(id)
      return thing ? allEntityTags(thing) : []
    }
  },
  'builtin'
)
