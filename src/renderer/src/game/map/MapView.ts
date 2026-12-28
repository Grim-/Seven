import { Container, Rectangle, Sprite, Texture } from 'pixi.js'
import { mapPictureIds, showsAt, spaceArea, tilesetOfTile, type MapLayer, type MapSpace, type ObjectLayerData } from '@shared/maps'
import { DEFAULT_PIVOT, findSpriteSlice, insetSliceRect, parseSpriteRef } from '@shared/spriteAtlas'
import { useData } from '../../store/data'
import { layerTypeOf } from '../../components/maps/layerTypes'
import '../../components/maps/layers'
import type { AssetManager } from '../engine/AssetManager'
import type { ChunkDrawer, ChunkPainter, DrawContext, PaintContext, PictureSprite, PieceTiles } from './paint'
import { chunkPictureSize, chunksInView, piecesInView, type ChunkSkip, type HeldMap, type TileChunk } from '@shared/mapLayers'
import type { Bounds, Point } from '@shared/shapes'
import { ChunkPictures, type ChunkPicture } from './ChunkPictures'
import { drawableImage } from './drawableImage'
import { frameDraws } from './FrameDraws'
import { GID_MASK } from '@shared/mapLayers/tileLayers'

/** A chunk on screen: what is drawn for it, and from what (a read of its tiles, or its far picture). */
interface LiveChunk {
  view: Container
  reads: number
  picture: ChunkPicture | null
  /** The texture made from its far picture, let go with it. */
  texture?: Texture
  /** The tiles a painted square shows, so it is painted again only when one of them changed. */
  tiles?: Uint32Array
}

const sameTiles = (a: Uint32Array, b: Uint32Array): boolean => a.length === b.length && a.every((gid, i) => gid === b[i])

/** Names a painted square of a chunk apart from the chunk's own picture. */
const pieceId = (chunk: string, piece: string): string => `${chunk}/${piece}`

function destroyLive(live: LiveChunk): void {
  live.view.destroy({ children: true })
  live.texture?.destroy(true)
}

interface ChunkedLayer {
  layer: MapLayer
  view: Container
  origin: Point
  paintChunk: ChunkPainter
  drawChunk?: ChunkDrawer
  pieceTiles?: PieceTiles
  ctx: PaintContext
  /** What is drawn now: chunks' pictures by chunk key, painted squares by `pieceId`. */
  live: Map<string, LiveChunk>
}

export class MapView {
  readonly root = new Container()
  private ids: string[] = []
  private frames = new Map<number, Texture | null>()
  private spriteFrames = new Map<string, PictureSprite | null>()
  private zoned: { layer: MapLayer; view: Container }[] = []
  /** Where the layers being painted sit on the map (the layers holding them added up). */
  private at: Point = { x: 0, y: 0 }
  private chunked: ChunkedLayer[] = []
  private zoom = 1
  /** Far out, each chunk is drawn once as a picture about its size on screen, and shown from it. */
  private readonly pictures = new ChunkPictures()
  private draw: DrawContext
  private stopRefresh: () => void
  /** The map's own picture of itself, shown far out. */
  private far: Sprite | null = null
  /** Draws waiting their turn (`frameDraws`), by what they draw, so a big stretch coming into view never stalls the stage. */
  private readonly waiting = new Map<string, object>()
  /** What the view being shown still waits for; the rest of `waiting` is dropped. */
  private wanting = new Set<string>()
  /** Draws that failed (each told to Problems once), never tried again from the same read. */
  private readonly broken = new Set<string>()
  /** Told as waiting draws are done; `all` once none is left. */
  onPainted: (all: boolean) => void = () => {}

  private constructor(
    /** The space drawn: one map layer of a map, at its own 0,0. */
    readonly map: MapSpace,
    private assets: AssetManager,
    /** Where the map's chunks are held: only those held are painted. */
    private held: HeldMap,
    textures: Map<string, Texture>
  ) {
    this.draw = { tilesets: map.tilesets, tile: map.tile, image: (asset) => drawableImage(textures.get(asset)?.source.resource), reader: held }
    this.stopRefresh = held.listenRefresh((_areas, chunks) => this.pictures.markStale(chunks))
  }

  static async load(map: MapSpace, assets: AssetManager, held: HeldMap, object: (target: Container, layer: ObjectLayerData) => void): Promise<MapView> {
    // Deduplicate parent asset IDs so multiple `<assetId>#<spriteId>` objects share one GPU texture
    const ids = [...new Set(mapPictureIds(map).map((id) => (id.startsWith('data:') ? id : parseSpriteRef(id).assetId)).filter(Boolean))]
    const textures = await assets.useAll(ids)
    const view = new MapView(map, assets, held, textures)
    view.ids = ids
    const ctx: PaintContext = {
      map,
      textures,
      object,
      tile: (gid) => view.frame(gid, textures),
      picture: (ref) => view.picture(ref, textures),
      reader: held,
      paint: (layers) => view.paint(layers, ctx)
    }
    const far = map.farPicture ? textures.get(map.farPicture.image) : undefined
    if (map.farPicture && far) {
      const { box } = map.farPicture
      view.far = new Sprite(far)
      view.far.position.set(box.x, box.y)
      view.far.width = box.w
      view.far.height = box.h
      view.far.visible = false
      view.root.addChild(view.far)
    }
    view.root.addChild(view.paint(map.layers, ctx))
    return view
  }

  /** Far out, a map with its own far picture shows it in place of the layers drawn from afar. */
  private farShown(): boolean {
    return Boolean(this.far) && chunkPictureSize(this.zoom, this.map.tile) !== null
  }

  private picture(ref: string, textures: Map<string, Texture>): PictureSprite | null {
    if (!ref) return null
    if (ref.startsWith('data:')) {
      const texture = textures.get(ref)
      return texture ? { texture, pivot: DEFAULT_PIVOT } : null
    }
    const { assetId, spriteId } = parseSpriteRef(ref)
    const base = textures.get(assetId)
    if (!base) return null
    if (!spriteId) return { texture: base, pivot: DEFAULT_PIVOT }

    const known = this.spriteFrames.get(ref)
    if (known !== undefined) return known

    const asset = useData.getState().assetById.get(assetId)
    const slice = findSpriteSlice(asset?.atlas, spriteId)
    if (!slice) {
      this.spriteFrames.set(ref, null)
      return null
    }
    const { sx, sy, sw, sh } = insetSliceRect(slice, asset?.atlas?.bleedInset ?? 0)
    if (sx + sw > base.width || sy + sh > base.height) {
      this.spriteFrames.set(ref, null)
      return null
    }
    const texture = new Texture({ source: base.source, frame: new Rectangle(sx, sy, sw, sh) })
    const result: PictureSprite = { texture, pivot: { x: slice.pivot.x, y: slice.pivot.y } }
    this.spriteFrames.set(ref, result)
    return result
  }

  private frame(gid: number, textures: Map<string, Texture>): Texture | null {
    const id = gid & GID_MASK
    const known = this.frames.get(id)
    if (known !== undefined) return known
    const set = tilesetOfTile(this.map.tilesets, id)
    const sheet = set && textures.get(set.image)
    let texture: Texture | null = null
    if (set && sheet) {
      const local = id - set.first
      const x = set.margin + (local % set.columns) * (set.tile.w + set.spacing)
      const y = set.margin + Math.floor(local / set.columns) * (set.tile.h + set.spacing)
      const maxInset = Math.min(set.tile.w, set.tile.h) * 0.25
      const inset = Math.max(0, Math.min(maxInset, set.bleedInset ?? 0))
      if (x + set.tile.w <= sheet.width && y + set.tile.h <= sheet.height) {
        texture = new Texture({
          source: sheet.source,
          frame: new Rectangle(x + inset, y + inset, Math.max(1e-3, set.tile.w - inset * 2), Math.max(1e-3, set.tile.h - inset * 2))
        })
      }
    }
    this.frames.set(id, texture)
    return texture
  }

  private paint(layers: MapLayer[], ctx: PaintContext): Container {
    const root = new Container()
    const parent = this.at
    for (const layer of layers) {
      const type = layerTypeOf(layer)
      if (!layer.visible || !type || !(type.paint || type.paintChunk)) continue
      const view = new Container()
      view.position.set(layer.offset.x, layer.offset.y)
      view.alpha = layer.opacity
      const origin = { x: parent.x + layer.offset.x, y: parent.y + layer.offset.y }
      if (type.paintChunk) this.chunked.push({ layer, view, origin, paintChunk: type.paintChunk, drawChunk: type.drawChunk, pieceTiles: type.pieceTiles, ctx, live: new Map() })
      else if (type.paint) {
        this.at = origin
        view.addChild(type.paint(layer, ctx))
        this.at = parent
      }
      if (layer.zoom.min !== null || layer.zoom.max !== null) this.zoned.push({ layer, view })
      root.addChild(view)
    }
    return root
  }

  /**
   * Shows the part of the map in `area` (the map's pixels): every layer kept in chunks paints the chunks it sees and
   * drops the ones it no longer does, so what the map holds follows what is on screen. Drawing waits its turn
   * (`onPainted`); until then a chunk shows what it showed before.
   */
  show(area: Bounds): void {
    this.wanting = new Set()
    const tile = this.map.tile
    const within = spaceArea(this.map)
    const size = chunkPictureSize(this.zoom, tile)
    const farShown = this.farShown()
    if (this.far) this.far.visible = farShown
    for (const held of this.chunked) {
      if (!held.view.visible) {
        for (const live of held.live.values()) destroyLive(live)
        held.live.clear()
        continue
      }
      const replaced = farShown && Boolean(held.drawChunk)
      held.view.renderable = !replaced
      if (replaced) {
        for (const live of held.live.values()) destroyLive(live)
        held.live.clear()
        continue
      }
      const from = { ...area, x: area.x - held.origin.x, y: area.y - held.origin.y }
      const seen = chunksInView(within, tile, from)
      this.pictures.keepOnly(held.layer.id, new Set(seen.map((c) => c.key)))
      const drawer = size === null ? undefined : held.drawChunk
      const wanted = new Set<string>()
      /** Chunks with no picture yet, which keep showing the squares painted before. */
      const waiting = new Set<string>()
      const pictured = (chunk: TileChunk, at: number, readable: boolean, draws: ChunkDrawer | undefined): void => {
        this.showPicture(held, chunk, at, readable, draws)
        if (held.live.has(chunk.key)) wanted.add(chunk.key)
        else waiting.add(chunk.key)
      }
      for (const chunk of seen) {
        const readable = this.held.holds(held.layer.id, chunk.key)
        if (drawer && size !== null) {
          pictured(chunk, size, readable, drawer)
          continue
        }
        if (!readable) {
          // Zooming in: the chunk shows its far picture until its tiles are read.
          pictured(chunk, Number.POSITIVE_INFINITY, false, held.drawChunk)
          continue
        }
        const reads = this.held.reads(held.layer.id, chunk.key)
        // Its tiles are painted only in the squares on screen, so a big chunk costs no more than what is seen of it.
        let unpainted = false
        for (const piece of piecesInView(chunk, tile, from)) {
          const key = pieceId(chunk.key, piece.key)
          wanted.add(key)
          const live = held.live.get(key)
          if (live?.reads === reads) continue
          if (!live) unpainted = true
          this.ask(`${held.layer.id}|${key}|${reads}`, () => this.paintPiece(held, chunk, piece))
        }
        // Coming in close, the chunk's far picture stays under its squares until they are all painted.
        if (unpainted) wanted.add(chunk.key)
      }
      for (const [key, live] of held.live) {
        if (wanted.has(key) || waiting.has(key.split('/')[0])) continue
        destroyLive(live)
        held.live.delete(key)
      }
    }
    for (const [id, owner] of this.waiting) {
      if (this.wanting.has(id)) continue
      frameDraws.cancel(owner)
      this.waiting.delete(id)
    }
  }

  /** Whether everything the view shows is drawn (nothing waits its turn). */
  get painted(): boolean {
    return this.waiting.size === 0
  }

  /** Has `draw` done in its turn; `id` names what is drawn and from which read of it. */
  private ask(id: string, draw: () => void): void {
    if (this.broken.has(id)) return
    this.wanting.add(id)
    if (this.waiting.has(id)) return
    const owner = {}
    this.waiting.set(id, owner)
    frameDraws.ask(owner, () => {
      this.waiting.delete(id)
      try {
        draw()
      } catch (err) {
        this.broken.add(id)
        throw err
      } finally {
        this.onPainted(this.painted)
      }
    })
  }

  /** Paints one square of a chunk; one whose own tiles are as painted is left alone (its chunk changed elsewhere). */
  private paintPiece(held: ChunkedLayer, chunk: TileChunk, piece: TileChunk): void {
    if (!this.held.holds(held.layer.id, chunk.key)) return
    const key = pieceId(chunk.key, piece.key)
    const reads = this.held.reads(held.layer.id, chunk.key)
    const tiles = held.pieceTiles?.(held.layer, piece, held.ctx.reader)
    const was = held.live.get(key)
    if (was?.tiles && tiles && sameTiles(was.tiles, tiles)) {
      was.reads = reads
      return
    }
    const painted = held.paintChunk(held.layer, held.ctx, piece)
    if (was) destroyLive(was)
    held.live.set(key, { view: painted, reads, picture: null, tiles })
    held.view.addChild(painted)
  }

  /** Shows a chunk from its far picture, having it drawn when its tiles can be read and it needs drawing. */
  private showPicture(held: ChunkedLayer, chunk: TileChunk, size: number, readable: boolean, drawer: ChunkDrawer | undefined): void {
    const reads = this.held.reads(held.layer.id, chunk.key)
    if (drawer && readable && this.pictures.wants(held.layer.id, chunk.key, size, reads, this.draw)) {
      this.ask(`${held.layer.id}|${chunk.key}|${reads}|${size}`, () => {
        if (!this.held.holds(held.layer.id, chunk.key)) return
        this.pictures.make(held.layer.id, chunk, this.map.tile, size, reads, this.draw, (g) => drawer(g, held.layer, chunk, this.draw))
        this.placePicture(held, chunk)
      })
    } else {
      const was = this.pictures.find(held.layer.id, chunk.key)
      if (was && was.size > size * 2) this.pictures.shrink(held.layer.id, chunk.key, size)
    }
    this.placePicture(held, chunk)
  }

  /** Puts a chunk's far picture, when it has one, on the stage in place of the one there. */
  private placePicture(held: ChunkedLayer, chunk: TileChunk): void {
    const reads = this.held.reads(held.layer.id, chunk.key)
    const picture = this.pictures.find(held.layer.id, chunk.key)
    const live = held.live.get(chunk.key)
    if (!picture || live?.picture === picture) return
    if (live) destroyLive(live)
    const texture = Texture.from(picture.canvas)
    const sprite = new Sprite(texture)
    sprite.position.set(chunk.column * this.map.tile.w, chunk.row * this.map.tile.h)
    sprite.width = chunk.columns * this.map.tile.w
    sprite.height = chunk.rows * this.map.tile.h
    held.live.set(chunk.key, { view: sprite, reads, picture, texture })
    held.view.addChild(sprite)
  }

  /** Far out, the chunks drawn from a picture big enough for this zoom, which need not be held; undefined while chunks are painted in full. */
  pictured(): ChunkSkip | undefined {
    const size = chunkPictureSize(this.zoom, this.map.tile)
    if (size === null) return undefined
    const farShown = this.farShown()
    const afar = new Set(this.chunked.filter((c) => c.drawChunk).map((c) => c.layer.id))
    return (layer, key) => (farShown && afar.has(layer)) || this.pictures.covers(layer, key, size)
  }

  zoomed(zoom: number): void {
    this.zoom = zoom
    for (const z of this.zoned) z.view.visible = showsAt(z.layer, zoom)
  }

  destroy(): void {
    this.stopRefresh()
    for (const owner of this.waiting.values()) frameDraws.cancel(owner)
    this.waiting.clear()
    for (const held of this.chunked) for (const live of held.live.values()) destroyLive(live)
    const releaseCaches = (node: Container): void => {
      if (node.isCachedAsTexture) node.cacheAsTexture(false)
      for (const child of node.children) {
        if (child instanceof Container) releaseCaches(child)
      }
    }
    releaseCaches(this.root)
    this.root.destroy({ children: true })
    for (const t of this.frames.values()) t?.destroy(false)
    this.frames.clear()
    for (const s of this.spriteFrames.values()) s?.texture.destroy(false)
    this.spriteFrames.clear()
    this.assets.releaseAll(this.ids)
  }
}
