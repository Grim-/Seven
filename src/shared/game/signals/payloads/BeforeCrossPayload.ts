import type { PayloadField } from '../../core'
import type { DestinationRecord } from '../../crossing/Destination'
import { CrossingPayload } from './CrossingPayload'

/** About to pass through. What hears it can turn them back, leave some behind, send them elsewhere, or have them wait. */
export class BeforeCrossPayload extends CrossingPayload {
  static readonly LABEL: string = 'About to pass through'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...CrossingPayload.FIELDS,
    refused: { kind: 'text', label: 'Refused', description: 'Why nobody may go, once something says so.', default: null }
  }

  declare refused: string | null
  private waits = 0
  private released: (() => void) | null = null

  /** Turns everyone back, saying why. */
  refuse(reason: string): void {
    this.refused ??= reason.trim() || 'The way is barred.'
  }

  sendTo(to: DestinationRecord): void {
    this.to = to
  }

  leaveBehind(who: string): void {
    this.who = this.who.filter((id) => id !== who)
  }

  /** Has them wait where they are until the returned function is called. */
  hold(): () => void {
    this.waits += 1
    let done = false
    return () => {
      if (done) return
      done = true
      this.waits -= 1
      if (this.waits === 0) this.released?.()
    }
  }

  get waiting(): boolean {
    return this.waits > 0
  }

  /** Called when the last thing holding them lets go. */
  onReleased(fn: () => void): void {
    this.released = fn
  }
}
