import { gameCatalog } from '../../../modules/game/characters'
import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { moveObjectState, objectStateClean } from '../trees/objectState'

registerPieceListConversion({
  id: 'object-state-v1',
  domain: 'object-state',
  title: 'Locks and containers keep their own state',
  description:
    'Each save’s separate record of map objects (locked or not, container gold and items, whether a container was filled) moves into the object’s own Lockable and Container pieces, saved with the object. Containers now hold real items. The separate record goes. Run it before playing those saves: until then their locks and container contents are not read.',
  done: 'Container',
  plans: () => storedPiecePlans((value) => ({ value, count: 0 }), { save: { convert: (save, raw, mapById) => moveObjectState(save, raw, mapById, gameCatalog()), clean: objectStateClean, retires: ['objects'] } })
})
