import { defTypes, onDefTypes } from '@shared/game/defs/defs'
import { gameCatalog } from '../../../../modules/game/characters'
import { logicTagReaderRegistry } from '../registry'

/** Every game definition type whose definitions carry tags (Items, Abilities, Buffs, Classes…) reads them through its own `tagsOf`. */
function syncDefTagReaders(): void {
  for (const def of defTypes()) {
    const { port, tagsOf } = def
    if (!port || !tagsOf || logicTagReaderRegistry.has(port.type)) continue
    logicTagReaderRegistry.register({ id: port.type, read: (id) => tagsOf(gameCatalog(), id) }, 'builtin')
  }
}

onDefTypes(syncDefTagReaders)
syncDefTagReaders()
