import { ChunkGrid } from 'agent_map_gen'
import type { GridArea } from '@shared/graphTypes'

/** How many chunks are kept: at a byte a cell, 4 MB, and several rows of chunks of the widest map. */
const KEPT_CHUNKS = 4096

/**
 * What a pass worked out per chunk, kept for the chunks used last: a pass whose parts each read the chunks around them
 * works a chunk out once instead of once per part (each of which would run the nodes before it again).
 */
export class ChunkKeep<V> {
  private readonly kept = new Map<string, V>()

  constructor(private readonly most = KEPT_CHUNKS) {}

  /** A chunk's value: the one kept, else `work`'s (one that fails is not kept). */
  async of(chunk: GridArea, work: () => Promise<V>): Promise<V> {
    const key = ChunkGrid.key(chunk)
    const had = this.kept.get(key)
    if (had !== undefined) {
      this.kept.delete(key)
      this.kept.set(key, had)
      return had
    }
    const made = await work()
    this.kept.set(key, made)
    if (this.kept.size > this.most) for (const oldest of this.kept.keys()) {
      this.kept.delete(oldest)
      break
    }
    return made
  }
}
