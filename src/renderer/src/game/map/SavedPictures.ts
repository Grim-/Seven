import type { MapData } from '@shared/maps'
import { HELD_READ_BATCH, type HeldMap, type TileChunk } from '@shared/mapLayers'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { noteFailure } from '../../store/problems'
import type { ChunkPictures } from './ChunkPictures'
import { frameDraws } from './FrameDraws'

/** How many reads of pictures are under way at once. */
const READS_AT_ONCE = 2

const id = (layer: string, key: string) => `${layer}|${key}`

/** A chunk whose saved picture is wanted. */
interface Wanted {
  layer: string
  chunk: TileChunk
  tile: { w: number; h: number }
  /** What it is taken to be drawn with (`DrawContext.look`). */
  from: object
}

/** Decodes a picture (a PNG, base64) for drawing. */
export type DecodePicture = (png: string) => Promise<CanvasImageSource>

const decodePng: DecodePicture = async (png) => {
  const image = new Image()
  image.src = `data:image/png;base64,${png}`
  await image.decode()
  return image
}

/**
 * Brings the pictures a held map's chunks were saved with (made as the map was saved) into its `ChunkPictures`, so a
 * chunk seen from afar needs neither its tiles nor drawing. Used by both studios and Play alike. What is on screen is
 * read first (`ask`), then what is around it, nearest first (`warm`). A chunk the store has no picture of as it is now
 * is refused: it counts as any other, its tiles read and drawn by the window.
 */
export class SavedPictures {
  /** Chunks with no saved picture: at which version, and in which round they were refused, until their tiles were tried (null). */
  private readonly refused = new Map<string, { version: string; round: number | null }>()
  private readonly front = new Map<string, Wanted>()
  /** Chunks around the view still to look at, nearest first, by layer. */
  private readonly behind = new Map<string, Wanted[]>()
  private readonly reading = new Set<string>()
  /** Pictures read, waiting their turn to be drawn into place. */
  private readonly placing = new Map<string, () => void>()
  /** Chunks whose store is ahead of what is known here, by the version known: asked for again once that changes. */
  private readonly behindStore = new Map<string, string>()
  private readonly listeners = new Set<() => void>()
  private drawn: { of: MapData; layers: ReadonlySet<string> } | null = null
  private reads = 0
  private rounds = 0
  private revision = 0
  private asked = false
  private telling = false
  private stopped = false

  constructor(
    private readonly held: HeldMap,
    private readonly pictures: ChunkPictures,
    private readonly decode: DecodePicture = decodePng
  ) {}

  /** Follows the map as it changes in its store; returns how to stop, which lets go of everything still waited for. */
  follow(): () => void {
    this.stopped = false
    const stop = this.held.listenRefresh(() => this.refreshed())
    this.askSoon()
    return () => {
      stop()
      this.stopped = true
      this.front.clear()
      this.behind.clear()
      for (const draw of this.placing.values()) frameDraws.cancel(draw)
      this.placing.clear()
      frameDraws.cancel(this)
    }
  }

  /** Calls `changed` after pictures arrived or were refused; returns how to stop. */
  listen(changed: () => void): () => void {
    this.listeners.add(changed)
    return () => this.listeners.delete(changed)
  }

  /** Changes whenever pictures arrive or are refused. */
  get changes(): number {
    return this.revision
  }

  /** How many times chunks were refused: each time, some that were left to their picture need their tiles read. */
  get refusals(): number {
    return this.rounds
  }

  /** Whether a layer's chunk is to be shown from its saved picture: its tiles need not be read for it. */
  expects(layer: string, key: string): boolean {
    if (!this.held.chunkPictures || !this.layers().has(layer)) return false
    const version = this.held.savedVersion(layer, key)
    return version !== undefined && this.refused.get(id(layer, key))?.version !== version
  }

  /** Whether something to show a layer's chunk from is still to come: its saved picture or, refused that, its tiles. */
  awaits(layer: string, key: string): boolean {
    return this.expects(layer, key) || typeof this.refused.get(id(layer, key))?.round === 'number'
  }

  /** The tiles of the chunks refused by `round` (`refusals` as their read began) were read, or couldn't be. */
  tried(round: number): void {
    let any = false
    for (const entry of this.refused.values()) {
      if (entry.round === null || entry.round > round) continue
      entry.round = null
      any = true
    }
    if (any) this.tell()
  }

  /** Has a chunk on screen shown from its saved picture; returns how to stop asking. */
  ask(layer: string, chunk: TileChunk, tile: { w: number; h: number }, from: object): () => void {
    const k = id(layer, chunk.key)
    const want: Wanted = { layer, chunk, tile, from }
    this.front.set(k, want)
    // Read already for what is around the view, it no longer waits for a pause in moving.
    const placing = this.placing.get(k)
    if (placing) frameDraws.ask(placing, placing)
    this.askSoon()
    return () => {
      if (this.front.get(k) === want) this.front.delete(k)
    }
  }

  /** Has a layer's chunks around the view (`chunks`, nearest first) ready from their saved pictures, in place of those asked for before. */
  warm(layer: string, chunks: readonly TileChunk[], tile: { w: number; h: number }, from: object): void {
    if (!this.held.chunkPictures) return
    if (chunks.length) this.behind.set(layer, chunks.map((chunk) => ({ layer, chunk, tile, from })))
    else this.behind.delete(layer)
    this.askSoon()
  }

  /** Leaves a chunk to the window's own drawing: its saved picture isn't what is to be shown (its tilesets are edited and not saved, say). */
  refuse(layer: string, key: string): void {
    const version = this.held.savedVersion(layer, key)
    if (version !== undefined) this.refuseAt([{ layer, key, version }])
  }

  /** The layers whose chunks are saved with pictures: every tile layer of the map. */
  private layers(): ReadonlySet<string> {
    const of = this.held.outline
    if (this.drawn?.of !== of) this.drawn = { of, layers: new Set(mapSpaces(of).flatMap((space) => tileLayersIn(space.layers)).map((l) => l.id)) }
    return this.drawn.layers
  }

  private refreshed(): void {
    // What was refused may have its picture now (its tilesets saved, or the map's pictures made).
    const again = [...this.refused.keys()]
    this.refused.clear()
    this.behindStore.clear()
    for (const k of again) this.nudge(k)
    this.askSoon()
  }

  private nudge(k: string): void {
    const at = k.lastIndexOf('|')
    this.pictures.nudge(k.slice(0, at), k.slice(at + 1))
  }

  private refuseAt(chunks: readonly { layer: string; key: string; version: string }[]): void {
    if (!chunks.length) return
    this.rounds++
    for (const { layer, key, version } of chunks) {
      const k = id(layer, key)
      this.refused.set(k, { version, round: this.rounds })
      this.front.delete(k)
      this.nudge(k)
    }
    this.tell()
  }

  /** Tells listeners once, after everything changing now has changed. */
  private tell(): void {
    this.revision++
    if (this.telling) return
    this.telling = true
    queueMicrotask(() => {
      this.telling = false
      for (const changed of [...this.listeners]) changed()
    })
  }

  /** Reads what is wanted once everything asking now has asked. */
  private askSoon(): void {
    if (this.asked || this.stopped) return
    this.asked = true
    queueMicrotask(() => {
      this.asked = false
      this.next()
    })
  }

  private next(): void {
    while (!this.stopped && this.reads < READS_AT_ONCE) {
      const batch = this.take(this.front.values())
      if (!batch.length) break
      this.read(batch).catch(noteFailure('maps', 'Could not show part of the map from its pictures'))
    }
    // What is around the view waits until nothing on screen is being read, and nobody is moving.
    if (this.stopped || this.reads || !this.behind.size) return
    frameDraws.askBackground(this, () => {
      if (this.stopped || this.reads) return
      const batch = this.takeBehind()
      if (batch.length) this.read(batch).catch(noteFailure('maps', 'Could not warm surrounding map pictures'))
    })
  }

  /** Whether a chunk's saved picture is to be read now. */
  private readable({ layer, chunk, from }: Wanted): boolean {
    const k = id(layer, chunk.key)
    if (this.reading.has(k) || this.placing.has(k) || !this.expects(layer, chunk.key)) return false
    if (this.behindStore.get(k) === this.held.savedVersion(layer, chunk.key)) return false
    return this.pictures.wants(layer, chunk.key, this.held.reads(layer, chunk.key), from)
  }

  private take(from: Iterable<Wanted>): Wanted[] {
    const batch: Wanted[] = []
    for (const want of from) {
      if (this.readable(want)) batch.push(want)
      if (batch.length === HELD_READ_BATCH) break
    }
    return batch
  }

  /** The next chunks around the view to read, the nearest of each layer in turn; a layer whose next is too far off to be kept is done. */
  private takeBehind(): Wanted[] {
    const batch: Wanted[] = []
    while (this.behind.size && batch.length < HELD_READ_BATCH) {
      for (const [layer, list] of [...this.behind]) {
        const at = list.findIndex((want) => this.readable(want))
        const want = at < 0 ? undefined : list[at]
        if (!want || !this.pictures.keeps(layer, want.chunk, want.tile)) {
          this.behind.delete(layer)
          continue
        }
        list.splice(0, at + 1)
        batch.push(want)
        if (batch.length === HELD_READ_BATCH) break
      }
    }
    return batch
  }

  private async read(batch: readonly Wanted[]): Promise<void> {
    const fetch = this.held.chunkPictures
    if (!fetch) return
    const asked = batch.map((want) => ({ ...want, key: want.chunk.key, version: this.held.savedVersion(want.layer, want.chunk.key)! }))
    const want: Record<string, string[]> = {}
    for (const { layer, key } of asked) {
      ;(want[layer] ??= []).push(key)
      this.reading.add(id(layer, key))
    }
    this.reads++
    const without: typeof asked = []
    try {
      const got = await fetch(want)
      await Promise.all(
        asked.map(async (one) => {
          const found = got[one.layer]?.[one.key]
          if (!found) without.push(one)
          else if (found.version !== one.version) this.behindStore.set(id(one.layer, one.key), one.version)
          else {
            const image = await this.decode(found.png)
            if (!this.stopped) this.place(one, one.version, image)
          }
        })
      )
    } catch (err) {
      // The window draws them itself.
      without.splice(0, without.length, ...asked.filter((one) => !this.placing.has(id(one.layer, one.key))))
      noteFailure('maps', 'Could not read the map’s pictures')(err)
    } finally {
      this.reads--
      for (const { layer, key } of asked) this.reading.delete(id(layer, key))
    }
    if (this.stopped) return
    this.refuseAt(without)
    this.askSoon()
  }

  /** Has a picture read put in place in its turn: at once for a chunk on screen, else when nothing on screen is to be drawn. */
  private place(want: Wanted, version: string, image: CanvasImageSource): void {
    const { layer, chunk, tile, from } = want
    const k = id(layer, chunk.key)
    const draw = (): void => {
      this.placing.delete(k)
      try {
        // Edited, or changed in the store, since: what it is now is asked for again.
        const stamp = this.held.readAt(layer, chunk.key, version)
        if (stamp !== null && this.pictures.wants(layer, chunk.key, stamp, from)) {
          this.pictures.place(layer, chunk, tile, stamp, from, (g) => g.drawImage(image, 0, 0, g.canvas.width, g.canvas.height))
        }
      } catch (err) {
        this.refuseAt([{ layer, key: chunk.key, version }])
        throw err
      } finally {
        this.tell()
        this.askSoon()
      }
    }
    this.placing.set(k, draw)
    if (this.front.has(k)) frameDraws.ask(draw, draw)
    else frameDraws.askBackground(draw, draw)
  }
}
