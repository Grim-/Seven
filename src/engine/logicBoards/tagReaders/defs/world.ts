import { worlds } from '../../../worlds/store'
import { logicTagReaderRegistry } from '../registry'

logicTagReaderRegistry.register({ id: 'world', read: (id) => (worlds.exists(id) ? worlds.meta(id).tags : []) }, 'builtin')
