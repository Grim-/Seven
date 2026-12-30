import { gameCatalog } from '../../../modules/game/characters'
import { registerPieceListConversion, storedPiecePlans } from '../pieceLists'
import { convertBodyPieces, isNode, moveObjectHealth, OLD_OBJECT_FIELDS, type ResistOf } from '../trees/bodyPieces'
import { withTraitsListed } from '../trees/looseTraits'

registerPieceListConversion({
  id: 'body-pieces-v1',
  domain: 'body-pieces',
  title: 'Merge Stats, Health and the rest into Body',
  description:
    'Stats, Health, Mortality and Destructible become one Body piece on every character, creature, template and map object; Flammable becomes a Flammable trait. Saved object damage moves onto the placed object. Decay and vanish settings are dropped: the dead now stay where they fell.',
  done: 'Body',
  plans: () => {
    const cat = gameCatalog()
    const resistOf: ResistOf = (t) => cat.damageType(t)?.resistedBy || `${t}_resist`
    return storedPiecePlans(withTraitsListed((v) => convertBodyPieces(v, resistOf)), {
      save: {
        convert: (save, raw, mapById) => moveObjectHealth(save, raw, mapById, cat, resistOf),
        clean: (raw) => {
          const states = isNode(raw.objects) ? Object.values(raw.objects).flatMap((m) => (isNode(m) ? Object.values(m) : [])) : []
          return !states.some((s) => isNode(s) && OLD_OBJECT_FIELDS.some((f) => f in s))
        }
      }
    })
  }
})
