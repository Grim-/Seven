import { beingOf, onMap, presenceOf, putBeing, removeBeing } from '@shared/game/beings'
import { Forms } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { registerBodySite } from '../body'

registerBodySite({
  id: 'being',
  restore(save, sealed, home, spot) {
    return putBeing(save, { ...home.state, entity: sealed.record, image: sealed.image, presence: onMap(spot.map, spot.at) })
  },
  find(save, uid, catalog) {
    const being = beingOf(save, uid)
    if (!being) return null
    const body = GameEntity.fromRecord(being.entity, catalog)
    const forms = body.comp(Forms)
    return {
      body,
      holder: null,
      actor: () => uid,
      standing: () => presenceOf(being.presence)?.spot?.() ?? null,
      parts: () => ({
        uid, name: forms?.top?.title ?? body.name,
        image: forms?.top?.image || being.image || '',
        comps: body.toRecord().comps
      }),
      keep: next => putBeing(next, { ...being, entity: body.toRecord() }),
      detach: next => removeBeing(next, uid),
      home: () => ({ key: uid, state: { image: being.image, faction: being.faction, disposition: being.disposition }, site: 'being' })
    }
  }
})
