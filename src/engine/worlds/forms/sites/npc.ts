import { Forms } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { offMaps, standOn } from '@shared/maps'
import { npcActorId } from '@shared/worldNpcs'
import { registerBodySite, standingOf } from '../body'

registerBodySite({
  id: 'npc',
  restore(save, sealed, home, spot) {
    return {
      ...save,
      npcs: { ...save.npcs, [home.key]: { ...home.state, game: sealed.record } },
      stand: standOn(save.stand, npcActorId(save.world, home.key), spot.map, spot.at)
    }
  },
  find(save, uid, catalog) {
    for (const [npcId, state] of Object.entries(save.npcs)) {
      if (!state?.game || state.game.uid !== uid) continue
      const entity = GameEntity.fromRecord(state.game, catalog)
      const forms = entity.comp(Forms)
      const actor = npcActorId(save.world, npcId)
      return {
        body: entity,
        holder: null,
        standing: () => standingOf(save, actor),
        parts: () => ({ uid: entity.uid, name: forms?.top?.title ?? entity.name, image: forms?.top?.image || String(state.image || ''), comps: entity.comps.map((c) => c.toJSON()) }),
        keep: (next) => ({ ...next, npcs: { ...next.npcs, [npcId]: { ...state, title: forms?.top?.title ?? state.title, game: entity.toRecord() } } }),
        detach: (next) => {
          return { ...next, npcs: { ...next.npcs, [npcId]: null }, stand: offMaps(next.stand, actor) }
        },
        actor: () => actor,
        home: () => {
          const { game: _game, ...rest } = state
          return { site: 'npc', key: npcId, state: rest }
        }
      }
    }
    return null
  }
})
