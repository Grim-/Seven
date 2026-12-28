import { cleanPropertyOverrides, type PropertyOverrides } from '../../../graphTypes'
import { registerComponent, type Verb } from '../../core'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

/** Runs a storyboard or logic board: a linked one by id (with its exposed property overrides) or one stored with the piece. */
export class OpenStoryboard extends WorldPiece {
  static readonly type: string = 'world.openStoryboard'
  static readonly LABEL: string = 'Run Board'
  static readonly DESCRIPTION: string = 'Runs a storyboard or logic board when used: a saved one with its property overrides, or a one-off board stored with the piece.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    storyboardId: { kind: 'storedAction' as const, label: 'board', default: '', description: 'Which storyboard or logic board runs.' },
    propertyOverrides: { kind: 'boardInputs' as const, default: {}, editedWith: 'storyboardId', description: 'Overrides for the board’s exposed properties.' },
    subInputs: { kind: 'boardInputs' as const, default: {}, editedWith: 'storyboardId', description: 'Legacy string inputs (migrated to propertyOverrides).' },
    graph: { kind: 'inlineBoard' as const, default: null, editedWith: 'storyboardId', description: 'A one-off board stored with this piece, used when no saved board is named.' },
    verb: { kind: 'text' as const, default: '', description: 'What using it is called, like "Pull {name}" (blank: Interact with {name}).' }
  }
  static readonly SENTENCE: string = 'Run board {storyboardId}'
  static readonly ICON: string = 'Film'

  get storyboardId(): string {
    return String(this.params.storyboardId ?? '').trim()
  }

  get propertyOverrides(): PropertyOverrides | undefined {
    return cleanPropertyOverrides(this.params.propertyOverrides)
  }

  get subInputs(): Record<string, string> | undefined {
    const v = this.params.subInputs as Record<string, string> | undefined
    return v && Object.keys(v).length ? v : undefined
  }

  get graph(): { nodes: unknown[] } | null {
    const g = this.params.graph as { nodes?: unknown } | null
    return g && Array.isArray(g.nodes) && g.nodes.length ? (g as { nodes: unknown[] }) : null
  }

  affordances(): Verb[] {
    if (!this.storyboardId && !this.graph) return []
    return [{ id: 'world.openStoryboard', key: 'storyboard', label: String(this.params.verb ?? '').trim() || 'Interact with {name}', rank: 15 }]
  }

  handle(event: ActionEvent): void {
    if (!this.storyboardId && !this.graph) return
    this.send(event, 'open_storyboard', {
      storyboardId: this.storyboardId,
      propertyOverrides: this.propertyOverrides ?? null,
      subInputs: this.subInputs ?? null,
      graph: this.graph
    })
    this.report(event, {}, this.storyboardId ? `Runs board ${this.storyboardId}.` : 'Runs its board.')
    this.next(event)
  }
}

registerComponent(OpenStoryboard)
