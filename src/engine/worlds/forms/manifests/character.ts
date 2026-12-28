import { Forms } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { onMap, putBeing } from '@shared/game/beings'
import { WorldError } from '../../store'
import { registerManifestMover } from '../body'

const STEP = 40

registerManifestMover('character', {
  place(save, parts, { near, catalog }) {
    if (!near) throw new WorldError('There is nowhere on the map to stand it.')
    const body = GameEntity.fromRecord({ uid: parts.uid, template: { kind: 'character', id: parts.uid }, name: parts.name, comps: parts.comps }, catalog)
    body.comp(Forms)?.settleAll()
    return putBeing(save, {
      entity: body.toRecord(),
      image: parts.image,
      presence: onMap({ ...near, at: { x: near.at.x + STEP, y: near.at.y } })
    })
  }
})
