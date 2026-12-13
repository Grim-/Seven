import { FlaskConical } from 'lucide-react'
import { Containment, heldItems, type Item } from '@shared/game/components'
import { GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import { sealInto } from '../../verbs'
import { readyAction, type ReadyTargetAction } from './registry'

const vessels = (actor: EntityRecord, catalog: Catalog): Item[] => heldItems(GameEntity.fromRecord(actor, catalog)).filter((i) => (i.comp(Containment)?.room ?? 0) > 0)

export function sealTargetActions(actor: EntityRecord | null | undefined, catalog: Catalog | null, target: EntityRecord | null | undefined): ReadyTargetAction[] {
  if (!actor || !catalog || !target || actor.uid === target.uid) return []
  return vessels(actor, catalog).map(item => {
    const key = 'seal:' + item.uid
    return {
      ...readyAction(key, 19, FlaskConical, 'Seal in ' + String(item.params.label || item.id), () => void sealInto(item.uid, target.uid)),
      interaction: { id: 'seal', key }
    }
  })
}
