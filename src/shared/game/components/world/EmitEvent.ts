import { registerComponent, GameEntity, type Component, type ParamSchema, type Verb, type WireSignal } from '../../core'
import { PART_TRIGGERS } from '../../partGroups'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class EmitEvent extends WorldPiece {
  static readonly type: string = 'world.emitEvent'
  static readonly LABEL: string = 'Emit Event'
  static readonly GROUP = PART_TRIGGERS
  static readonly DESCRIPTION: string = 'Sends a named event down every link leaving this map thing. Reactions on the linked things listen for it.'
  static readonly PARAMS: ParamSchema = {
    ...WorldPiece.PARAMS_BASE,
    event: { kind: 'text' as const, default: '', description: 'The event name, e.g. FireTrap.' }
  }
  static readonly SENTENCE: string = 'Send {event} down its links'
  static readonly ICON: string = 'Cable'
  static readonly AIMS: boolean = false

  static readonly activate: Verb = { id: 'wire.activate', label: 'Activate {name}', rank: Number.MAX_SAFE_INTEGER }

  affordances(): Verb[] {
    return this.emits().length ? [EmitEvent.activate] : []
  }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof GameEntity || super.canApply(host)
  }

  emits(): WireSignal[] {
    const name = String(this.params.event ?? '').trim()
    return name ? [{ signal: name, label: name }] : []
  }

  handle(event: ActionEvent): void {
    const name = String(this.params.event ?? '').trim()
    if (name) event.view?.({ kind: 'link_emit', data: { event: name, actorSheet: event.actorSheet, path: Array.isArray(event.linkPath) ? event.linkPath : [] }, entity: String(event.origin ?? event.user.uid) })
    this.report(event, {}, name ? `Sent ${name}.` : 'No event to send.')
    this.next(event)
  }
}

registerComponent(EmitEvent)
