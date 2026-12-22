import { logicTagReaderRegistry } from '../registry'
import { sheetTags } from '../sheetTags'

logicTagReaderRegistry.register({ id: 'entity', read: (id, { worldId }) => sheetTags(id, worldId) }, 'builtin')
