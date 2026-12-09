import { Forms } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { npcActorId } from '@shared/worldNpcs'
import { registerBodySite, standingOf } from '../body'

registerBodySite({
  find(save, uid, catalog) {
    for (const [npcId, state] of Object.entries(save.npcs)) {
      if (!state?.game || state.game.uid !== uid) continue
      const entity = GameEntity.fromRecord(state.game, catalog)
      const forms = entity.comp(Forms)
      if (!forms) return null
      const actor = npcActorId(save.world, npcId)
      return {
        forms,
        holder: null,
        standing: () => standingOf(save, actor),
        parts: () => ({ uid: entity.uid, name: forms.top?.title ?? entity.name, image: forms.top?.image || String(state.image || ''), comps: entity.comps.map((c) => c.toJSON()) }),
        keep: (next) => ({ ...next, npcs: { ...next.npcs, [npcId]: { ...state, title: forms.top?.title ?? state.title, game: entity.toRecord() } } }),
        detach: (next) => {
          const { [npcId]: _gone, ...npcs } = next.npcs
          const stand = Object.fromEntries(Object.entries(next.stand).map(([map, list]) => [map, Object.fromEntries(Object.entries(list).filter(([who]) => who !== actor))]))
          return { ...next, npcs, stand }
        }
      }
    }
    return null
  }
})
