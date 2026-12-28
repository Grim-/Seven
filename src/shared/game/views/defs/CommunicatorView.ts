import { PieceView } from '../PieceView'

export interface CommunicatorViewSource {
  readonly deviceTitle: string
  readonly channel: 'arcane' | 'voice' | 'text' | 'telepathy'
  readonly range: 'world' | 'region' | 'map'
  readonly canContactDead: boolean
  readonly requiresEquipped: boolean
  usable(): boolean
}

/** Diegetic long-distance contact view provided by any `Communicator` piece (on a map object, item, or character). */
export class CommunicatorView extends PieceView<CommunicatorViewSource> {
  readonly kind = 'communicator'
  readonly label = 'Use {name}'
  readonly icon = 'Radio'
  readonly description = 'Attune and transmit messages to distant contacts within reach.'
  override readonly rank = 40
  override readonly presentations = ['window'] as const

  override get subject(): string | undefined {
    return this.provider.deviceTitle || undefined
  }

  override check(): true | string {
    return this.provider.usable() ? true : 'Must be equipped to use.'
  }
}
