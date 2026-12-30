/** An entry work makes or changes, by kind and id. */
export interface WorkMade {
  kind: string
  id: string
}

/** What a piece of work says about itself when it starts. */
export interface WorkSpec {
  /** What it does, as a person would say it ("Loading the map", "Baking Riverlands"). */
  label: string
  /** Where it belongs (maps, play, chat…), so each surface shows its own. */
  area: string
  /** What it counts in (chunks, steps, files); left out when it can't count. */
  unit?: string
  /** How many `unit`s there are, when known. */
  total?: number
  /** What it is about (a map's id, say), so a studio can show the work of what it has open. */
  subject?: string
  /** The entry it makes or changes, for surfaces to open once it ends (the work list's Open). */
  made?: WorkMade
  /** A big job (a bake, an import): once finished it stays listed until dismissed. Failed work always does. */
  kept?: boolean
  /** Heavy canvas-mutating work (bulk paint, fill, bake, undo) that locks its map behind a loading screen while running. */
  blocking?: boolean
  /** When `blocking`, show the loading screen immediately (0ms) instead of waiting for `WORK_SHOWN_AFTER_MS`. */
  immediate?: boolean
  /** Whether it watches its signal and stops at its next safe point once it aborts; with neither this nor `cancel`, no surface offers Cancel. */
  cancellable?: boolean
  /** Stops the work at its next safe point, besides its signal aborting. */
  cancel?: () => void
}

export type WorkState = 'running' | 'done' | 'failed' | 'cancelled'

/** A piece of work as surfaces show it. */
export interface WorkItem {
  id: string
  label: string
  area: string
  unit: string | null
  subject: string | null
  made: WorkMade | null
  /** Whether it stays listed once finished, until dismissed. */
  kept: boolean
  /** Whether it locks its subject canvas behind a loading screen while running past the show delay. */
  blocking: boolean
  /** When `blocking`, show the loading screen immediately without waiting for `WORK_SHOWN_AFTER_MS`. */
  immediate: boolean
  done: number
  total: number | null
  /** How many were done when it last started counting (`recount`), so its pace is its own. */
  startedDone: number
  /** What it is doing now, when it says. */
  phase: string | null
  cancellable: boolean
  state: WorkState
  /** When it started and, once over, ended (ms since the epoch). */
  started: number
  ended: number | null
  /** Why it failed. */
  error: string | null
}

/** What reporting work gives back: how to say how far it got, and how it ended. */
export interface WorkHandle {
  readonly id: string
  /** Aborted when the work is cancelled: check it at safe points. */
  readonly signal: AbortSignal
  /** `n` more done (1 when left out). */
  step(n?: number): void
  /** How many there are, once known or when it changes. */
  total(n: number): void
  /** What it is doing now. */
  phase(text: string | null): void
  /** Counts afresh, from `done` (none when left out), in `unit` of `total` (a new stage that counts in something else: files after megabytes); its pace counts from there. */
  recount(unit: string | null, total: number | null, done?: number): void
  end(): void
  /**
   * It failed: shown as failed and routed to Problems; `routed` when the error is thrown on to code that routes it itself
   * (shown as failed, never routed twice).
   */
  fail(err: unknown, routed?: boolean): void
}
