import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js'
import { mapPictureIds, showsAt, spaceArea, tilesetOfTile, type MapLayer, type MapSpace, type ObjectLayerData } from '@shared/maps'
import { DEFAULT_PIVOT, findSpriteSlice, insetSliceRect, parseSpriteRef } from '@shared/spriteAtlas'
import { useData } from '../../store/data'
import { layerTypeOf } from '../../components/maps/layerTypes'
import '../../components/maps/layers'
import type { AssetManager } from '../engine/AssetManager'
import type { ChunkDrawer, ChunkPainter, DrawContext, PaintContext, PictureSprite, PieceTiles } from './paint'
import { chunkIn } from '@shared/mapLayers/chunk'
import { chunkPictureSize, chunksInView, mapResidencyBudget, orderChunksByDistance, piecesInView, viewportChunkCenter, type ChunkSkip, type HeldMap, type TileChunk } from '@shared/mapLayers'
import { useGameplaySettings } from '../../components/play/settings/gameplaySettingsStore'
import { pictureZoomFactor } from '@shared/mapLayers/picture'
import type { Bounds, Point } from '@shared/shapes'
import { ChunkPictures, type ChunkPicture } from './ChunkPictures'
import { SavedPictures } from './SavedPictures'
import { drawableImage } from './drawableImage'
import { frameDraws, type FrameDraw } from './FrameDraws'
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
  private zoomScaled: { zoomScale: number; view: Container; baseX: number; baseY: number; cx: number; cy: number }[] = []
  /** Where the layers being painted sit on the map (the layers holding them added up). */
  private at: Point = { x: 0, y: 0 }
  private chunked: ChunkedLayer[] = []
  private zoom = 1
  /** Far out, each chunk is drawn once as a picture good for every zoom that far, and shown from it. */
  private readonly pictures = new ChunkPictures(mapResidencyBudget(useGameplaySettings.getState().settings.chunkRing))
  /** Brings the pictures the map was saved with into `pictures`, as the studios do. */
  private readonly saved: SavedPictures
  private readonly stopSaved: (() => void)[]
  /** Chunks shown from their saved pictures once those come, by what they wait as (`waiting`). */
  private readonly expecting = new Map<string, { held: ChunkedLayer; chunk: TileChunk }>()
  /** How often chunks were refused their saved picture, as last told (`onTilesNeeded`). */
  private refusals = 0
  /** The chunk in the middle of the view, by layer, as the chunks around it were last made ready. */
  private readonly warmed = new Map<string, string>()
  private stopSettings: () => void
  private draw: DrawContext
  private stopRefresh: () => void
  /** The map's own picture of itself, shown far out. */
  private far: Sprite | null = null
  /** What is still to be drawn (each with how to stop it), by what it draws: draws waiting their turn (`frameDraws`), so a big stretch coming into view never stalls the stage, and saved pictures on their way. */
  private readonly waiting = new Map<string, () => void>()
  /** What the view being shown still waits for; the rest of `waiting` is dropped. */
  private wanting = new Set<string>()
  /** Draws that failed (each told to Problems once), never tried again from the same read. */
  private readonly broken = new Set<string>()
  /** Told as waiting draws are done; `all` once none is left. */
  onPainted: (all: boolean) => void = () => {}
  /** Told when chunks left out by `pictured` need their tiles read after all: they have no saved picture. */
  onTilesNeeded: () => void = () => {}

  private constructor(
    /** The space drawn: one map layer of a map, at its own 0,0. */
    readonly map: MapSpace,
    private assets: AssetManager,
    /** Where the map's chunks are held: only those held are painted. */
    private held: HeldMap,
    textures: Map<string, Texture>
  ) {
    this.draw = { tilesets: map.tilesets, tile: map.tile, image: (asset) => drawableImage(textures.get(asset)?.source.resource), reader: held }
    this.stopRefresh = held.listenRefresh((_areas, chunks) => {
      this.pictures.markStale(chunks)
      this.warmed.clear()
    })
    this.saved = new SavedPictures(held, this.pictures)
    this.stopSaved = [this.saved.follow(), this.saved.listen(() => this.savedChanged())]
    this.stopSettings = useGameplaySettings.subscribe((state) => {
      this.pictures.setBudget(mapResidencyBudget(state.settings.chunkRing))
    })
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
      if ('zoomScale' in layer && layer.zoomScale && 'size' in layer && 'scale' in layer) {
        this.zoomScaled.push({
          zoomScale: layer.zoomScale,
          view,
          baseX: layer.offset.x,
          baseY: layer.offset.y,
          cx: (layer.size.w * layer.scale) / 2,
          cy: (layer.size.h * layer.scale) / 2
        })
      }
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
    const afar = chunkPictureSize(this.zoom, tile) !== null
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
      const centre = viewportChunkCenter(from, tile)
      this.pictures.keepOnly(held.layer.id, new Set(seen.map((c) => c.key)), centre)
      if (held.drawChunk) this.warmAround(held.layer, centre)
      const drawer = afar ? held.drawChunk : undefined
      const wanted = new Set<string>()
      /** Chunks with no picture yet, which keep showing the squares painted before. */
      const waiting = new Set<string>()
      const pictured = (chunk: TileChunk, readable: boolean): void => {
        this.showPicture(held, chunk, readable)
        if (held.live.has(chunk.key)) wanted.add(chunk.key)
        else waiting.add(chunk.key)
      }
      for (const chunk of seen) {
        const readable = this.held.holds(held.layer.id, chunk.key)
        // Zooming in, a chunk shows its far picture until its tiles are read.
        if (drawer || !readable) {
          pictured(chunk, readable)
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
    for (const [id, stop] of this.waiting) {
      if (this.wanting.has(id)) continue
      stop()
      this.waiting.delete(id)
      this.expecting.delete(id)
    }
  }

  /** Has the chunks around the view ready from their saved pictures, nearest first, asked again as the view's middle enters another chunk. */
  private warmAround(layer: MapLayer, centre: { col: number; row: number }): void {
    const at = `${Math.floor(centre.col)},${Math.floor(centre.row)}`
    if (this.warmed.get(layer.id) === at) return
    this.warmed.set(layer.id, at)
    const budget = mapResidencyBudget(useGameplaySettings.getState().settings.chunkRing)
    const nearest = orderChunksByDistance(new Set(this.held.kept(layer)), centre.col, centre.row, undefined, budget.maxOffscreenPictures)
    this.saved.warm(layer.id, nearest.flatMap((key) => chunkIn(key) ?? []), this.map.tile, this.draw)
  }

  /** Saved pictures came, or were refused: the chunks waiting for them follow. */
  private savedChanged(): void {
    let done = false
    for (const [id, { held, chunk }] of this.expecting) {
      const layer = held.layer.id
      if (this.saved.expects(layer, chunk.key) && this.pictures.wants(layer, chunk.key, this.held.reads(layer, chunk.key), this.draw)) continue
      this.waiting.get(id)?.()
      this.waiting.delete(id)
      this.expecting.delete(id)
      this.placePicture(held, chunk)
      done = true
    }
    const refused = this.saved.refusals !== this.refusals
    this.refusals = this.saved.refusals
    if (refused) this.onTilesNeeded()
    if (done) this.onPainted(this.painted)
  }

  /** Whether everything the view shows is drawn (nothing waits its turn). */
  get painted(): boolean {
    return this.waiting.size === 0
  }

  /** Has `draw` done in its turn, a part at a time while it says more is left; `id` names what is drawn and from which read of it. */
  private ask(id: string, draw: FrameDraw): void {
    if (this.broken.has(id)) return
    this.wanting.add(id)
    if (this.waiting.has(id)) return
    const owner = {}
    this.waiting.set(id, () => frameDraws.cancel(owner))
    frameDraws.ask(owner, () => {
      let more = false
      try {
        more = draw() === true
      } catch (err) {
        this.broken.add(id)
        throw err
      } finally {
        if (!more) {
          this.waiting.delete(id)
          this.onPainted(this.painted)
        }
      }
      return more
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

  /** Has a chunk shown from its saved picture once that comes (`savedChanged`). */
  private expect(held: ChunkedLayer, chunk: TileChunk): void {
    const id = `${held.layer.id}|${chunk.key}|saved`
    this.wanting.add(id)
    if (this.waiting.has(id)) return
    this.expecting.set(id, { held, chunk })
    this.waiting.set(id, this.saved.ask(held.layer.id, chunk, this.map.tile, this.draw))
  }

  /** Shows a chunk from its far picture: the one it was saved with, else one drawn when its tiles can be read and it needs drawing. */
  private showPicture(held: ChunkedLayer, chunk: TileChunk, readable: boolean): void {
    const drawer = held.drawChunk
    const layer = held.layer.id
    const reads = this.held.reads(layer, chunk.key)
    const wants = Boolean(drawer) && this.pictures.wants(layer, chunk.key, reads, this.draw)
    if (wants && this.saved.expects(layer, chunk.key)) this.expect(held, chunk)
    else if (drawer && readable && wants) {
      const bake = this.pictures.bake(
        layer,
        chunk,
        this.map.tile,
        reads,
        this.draw,
        (g, rows) => drawer(g, held.layer, rows, this.draw),
        () => this.held.holds(layer, chunk.key) && this.held.reads(layer, chunk.key) === reads
      )
      this.ask(`${layer}|${chunk.key}|${reads}`, () => {
        if (bake()) return true
        this.placePicture(held, chunk)
        return false
      })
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
    // Smaller copies made on the graphics card keep it smooth however far out it is shown.
    const texture = new Texture({ source: new CanvasSource({ resource: picture.canvas, autoGenerateMipmaps: true }) })
    const sprite = new Sprite(texture)
    sprite.position.set(chunk.column * this.map.tile.w, chunk.row * this.map.tile.h)
    sprite.width = chunk.columns * this.map.tile.w
    sprite.height = chunk.rows * this.map.tile.h
    held.live.set(chunk.key, { view: sprite, reads, picture, texture })
    held.view.addChild(sprite)
  }

  /** Far out, the chunks drawn from their pictures, which need not be held; undefined while chunks are painted in full. */
  pictured(): ChunkSkip | undefined {
    if (chunkPictureSize(this.zoom, this.map.tile) === null) return undefined
    const farShown = this.farShown()
    const afar = new Set(this.chunked.filter((c) => c.drawChunk).map((c) => c.layer.id))
    return (layer, key) => (farShown && afar.has(layer)) || this.pictures.covers(layer, key) || this.saved.expects(layer, key)
  }

  zoomed(zoom: number): void {
    this.zoom = zoom
    for (const z of this.zoned) z.view.visible = showsAt(z.layer, zoom)
    for (const s of this.zoomScaled) {
      const f = pictureZoomFactor(s.zoomScale, zoom)
      s.view.scale.set(f)
      s.view.position.set(s.baseX + s.cx * (1 - f), s.baseY + s.cy * (1 - f))
    }
  }

  destroy(): void {
    this.stopRefresh()
    this.stopSettings()
    for (const stop of this.stopSaved) stop()
    this.pictures.clear()
    for (const stop of this.waiting.values()) stop()
    this.waiting.clear()
    this.expecting.clear()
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
