import { picturesIn } from '@shared/mapGen/pictures'
import type { MapGraph } from '@shared/mapGraphs'
import type { AppliedChange, GraphApply } from '@shared/mapGen/graphApply'
import type { MapRef } from '@shared/mapGen/mapRef'
import { readImage } from '../../lib/assetSource'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useData } from '../../store/data'
import { noteFailure } from '../../store/problems'
import type { EditorCommand } from '../../lib/commandHistory'

/** Where a studio's stored changes go, and how it follows them. */
export interface StoredChangeHost {
  target: MapRef
  /** The stored map changed (a change made, taken back or put on again): the studio holds it as stored now. */
  settled(change: AppliedChange): void
}

/**
 * Converts any non-PNG picture assets referenced by `graph` into base64 PNGs via the window's canvas decoder
 * so the engine can evaluate `Image` nodes on JPEG/WebP/GIF/AVIF/SVG pictures too. Standard PNGs are read
 * directly off disk in the engine with zero IPC overhead.
 */
async function suppliedPicturesFor(graph: MapGraph): Promise<Record<string, string> | undefined> {
  const ids = picturesIn(graph)
  if (!ids.length) return undefined
  const assets = useData.getState().assetById
  const out: Record<string, string> = {}
  for (const id of ids) {
    const meta = assets.get(id)
    if (meta?.mime === 'image/png') continue
    const bitmap = await readImage(id)
    if (!bitmap) continue
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const g = canvas.getContext('2d')
    if (!g) {
      canvas.width = canvas.height = 0
      continue
    }
    g.drawImage(bitmap, 0, 0)
    const dataUrl = canvas.toDataURL('image/png')
    canvas.width = canvas.height = 0
    const comma = dataUrl.indexOf(',')
    if (comma >= 0) out[id] = dataUrl.slice(comma + 1)
  }
  return Object.keys(out).length ? out : undefined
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
    const pictures = apply.pictures ?? (await suppliedPicturesFor(apply.graph))
    const change = await engine('maps.applyGraph', { ...apply, ...(pictures ? { pictures } : {}), target: host.target })
    host.settled(change)
    return new StoredChange(host, change)
  }

  get cells() {
    return this.change.cells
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
