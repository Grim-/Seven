import type { AppliedChange, GraphApply } from '@shared/mapGen/graphApply'
import type { MapRef } from '@shared/mapGen/mapRef'
import { HeldMap } from '@shared/mapLayers'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { windowWork } from '../../store/work'
import type { EditorCommand } from '../../lib/commandHistory'

type Chunks = Record<string, Record<string, unknown>>

/** Where a studio's stored changes go, and how it follows them. */
export interface StoredChangeHost {
  target: MapRef
  /** The map's chunks as stored now. */
  chunks(want: Record<string, string[]>): Promise<Chunks>
  /** The stored map changed (a change made, taken back or put on again): the studio holds it as stored now. */
  settled(change: AppliedChange): void
}

/** What is left to read of `want` once `got` has some of it. */
function missing(want: Record<string, string[]>, got: Chunks): Record<string, string[]> {
  const rest: Record<string, string[]> = {}
  for (const [layer, keys] of Object.entries(want)) {
    const left = keys.filter((key) => !(key in (got[layer] ?? {})))
    if (left.length) rest[layer] = left
  }
  return rest
}

/**
 * A change made in the store a batch of chunks at a time (a graph applied), kept so it can be taken back, and that
 * taken back so it can be put on again. Taking back and putting on again are the same: the engine puts back what its
 * record kept and keeps what that replaces. Each waits for the one before it.
 */
export class StoredChange {
  private queue: Promise<void> = Promise.resolve()

  private constructor(
    private readonly host: StoredChangeHost,
    private change: AppliedChange
  ) {}

  /** Applies a graph to the host's stored map. */
  static async apply(host: StoredChangeHost, apply: Omit<GraphApply, 'target'>): Promise<StoredChange> {
    const change = await engine('maps.applyGraph', { ...apply, target: host.target })
    host.settled(change)
    return new StoredChange(host, change)
  }

  get cells() {
    return this.change.cells
  }

  /**
   * The map as it was before the change, read a chunk at a time: the chunks the change replaced from its record, the
   * rest as stored now.
   */
  before(): HeldMap {
    const { undo, before } = this.change
    return new HeldMap(before.map, before.layers, async (want) => {
      const kept = await engine('maps.changedChunks', { id: undo, want })
      const rest = missing(want, kept)
      const now = Object.keys(rest).length ? await this.host.chunks(rest) : {}
      const out: Chunks = {}
      for (const layer of Object.keys(want)) out[layer] = { ...now[layer], ...kept[layer] }
      return out
    }, null, windowWork)
  }

  /** Takes the change back, or puts it on again once taken back. */
  flip(): Promise<void> {
    const run = async () => {
      this.change = await engine('maps.undoChange', { target: this.host.target, id: this.change.undo })
      this.host.settled(this.change)
    }
    // It runs once the one before settles, either way: that one's failure went to whoever asked for it.
    this.queue = this.queue.then(run, run)
    return this.queue
  }

  /** Lets go of its record: it can no longer be taken back. */
  forget(): void {
    const drop = () => engine('maps.dropChange', { id: this.change.undo })
    void this.queue.then(drop, drop).catch(noteFailure('maps', 'Could not let go of an undo record'))
  }

  /** The change as an undo step; `follow` changes what goes with the map's cells each way (a world's regions). */
  command(label: string, follow?: { done(): void; undone(): void }): EditorCommand {
    return {
      label,
      undo: () => this.flip().then(() => follow?.undone(), failed(`Could not undo ${label}`)),
      execute: () => this.flip().then(() => follow?.done(), failed(`Could not redo ${label}`)),
      dispose: () => this.forget()
    }
  }
}
