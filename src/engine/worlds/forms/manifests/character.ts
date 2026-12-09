import { Forms } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { npcActorId } from '@shared/worldNpcs'
import { WorldError } from '../../store'
import { registerManifestMover } from '../body'

const STEP = 40

registerManifestMover('character', {
  place(save, parts, { world, near, catalog }) {
    if (!near) throw new WorldError('There is nowhere on the map to stand it.')
    const body = GameEntity.fromRecord({ uid: parts.uid, template: { kind: 'character', id: parts.uid }, name: parts.name, comps: parts.comps }, catalog)
    body.comp(Forms)?.settleAll()
    const game = body.toRecord()
    return {
      ...save,
      npcs: { ...save.npcs, [parts.uid]: { title: parts.name, image: parts.image || null, game } },
      stand: { ...save.stand, [near.map]: { ...(save.stand[near.map] ?? {}), [npcActorId(world, parts.uid)]: { at: { x: near.at.x + STEP, y: near.at.y } } } }
    }
  }
})
