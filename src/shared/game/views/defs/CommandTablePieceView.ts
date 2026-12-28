import { PieceView } from '../PieceView'

export interface CommandTableViewSource {
  readonly title: string
  readonly subtitle: string
  readonly factionId: string
  readonly requiredRank: string
  readonly backdropImage: string
  usable(): boolean
}

/** Full-stage War Room / Command Table view provided by a `CommandTable` piece. */
export class CommandTablePieceView extends PieceView<CommandTableViewSource> {
  readonly kind = 'command_table'
  readonly label = 'Command from {name}'
  readonly icon = 'Crown'
  readonly description = 'Open the faction War Room to enact decrees, manage diplomacy, and convene summits.'
  override readonly rank = 30
  override readonly presentations = ['stage'] as const

  override get subject(): string | undefined {
    return this.provider.title || undefined
  }

  override check(): true | string {
    if (!this.provider.factionId) return 'No faction is assigned to this command table.'
    return this.provider.usable() ? true : 'Must be equipped to command from.'
  }
}
