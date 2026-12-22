import { WORLD, type EffectGroup } from '../../effectGroups'
import { GameEntity, type Component, type Verb } from '../../core'
import { ActionPiece, type ActionEvent } from '../Action'
import { isPassiveHost } from '../Buffs'
import { Effects } from '../Effects'
import { WorldEffects } from '../WorldEffects'
import { Reaction } from '../Reaction'

export abstract class WorldPiece extends ActionPiece {
  static readonly GROUP: EffectGroup | null = WORLD
  static readonly activate: Verb = { id: 'world.activate', label: 'Activate {name}', rank: 40 }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof GameEntity || host instanceof Effects || host instanceof WorldEffects || host instanceof Reaction || isPassiveHost(host)
      ? true
      : 'only on interactive entities (props, NPCs, places, items), cards, world events, reactions, or traits'
  }

  affordances(): Verb[] {
    return [WorldPiece.activate]
  }

  send(event: ActionEvent, kind: string, data: Record<string, unknown>): void {
    event.view?.({ kind, data, entity: event.target?.uid ?? null })
  }
}
