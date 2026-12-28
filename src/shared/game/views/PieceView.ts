/**
 * Base declaration for a diegetic view provided by a piece or by an entity/map object itself.
 * Shared code holds zero React or UI: a `PieceView` states what the view is for, what provides it,
 * what conditions must hold to open it, and which presentation kinds it supports.
 */
export abstract class PieceView<TProvider = unknown> {
  /** View kind key in Play's view registry (e.g. 'communicator', 'world_map', 'lore_folio'). */
  abstract readonly kind: string
  /** Verb/menu label template (`{name}` resolves to the host thing's name). */
  abstract readonly label: string
  /** Icon identifier for menus and headers. */
  abstract readonly icon: string
  /** Plain description of what this view lets a player or agent do. */
  abstract readonly description: string
  /** Menu priority rank (lower comes first; primary action on left-click is lowest rank). */
  readonly rank: number = 40
  /** Extensible presentation kind IDs this view supports (first supported one is used by default). */
  readonly presentations: readonly string[] = ['window']

  constructor(readonly provider: TProvider) {}

  /** Stable key distinguishing multiple views on the same thing. */
  get id(): string {
    return this.kind
  }

  /** Optional subject label (e.g. custom container/device title). */
  get subject(): string | undefined {
    return undefined
  }

  /** Checks whether this view can open right now; returns `true` or the plain reason it cannot. */
  check(): true | string {
    return true
  }
}
