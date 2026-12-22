import { logicTagReaderRegistry } from '../registry'
import { sheetTags } from '../sheetTags'

logicTagReaderRegistry.register({ id: 'character', read: (id, { worldId }) => sheetTags(id, worldId) }, 'builtin')
