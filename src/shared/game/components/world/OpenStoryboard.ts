import { registerComponent, type Verb } from '../../core'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class OpenStoryboard extends WorldPiece {
  static readonly type: string = 'world.openStoryboard'
  static readonly LABEL: string = 'Open Storyboard'
  static readonly DESCRIPTION: string = 'Opens the illustrated Storyboard Stage for a Storyboard.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    storyboardId: { kind: 'storedAction' as const, default: '', description: 'Which Storyboard to open on the Stage.' }
  }
  static readonly SENTENCE: string = 'Open storyboard {storyboardId} on stage'
  static readonly ICON: string = 'Film'

  affordances(): Verb[] {
    return String(this.params.storyboardId ?? '').trim()
      ? [{ id: 'world.openStoryboard', label: 'Interact with {name}', rank: 15 }]
      : []
  }

  handle(event: ActionEvent): void {
    const storyboardId = String(this.params.storyboardId ?? '').trim()
    if (!storyboardId) return
    this.send(event, 'open_storyboard', { storyboardId })
    this.report(event, {}, `Opens storyboard ${storyboardId}.`)
    this.next(event)
  }
}

registerComponent(OpenStoryboard)
