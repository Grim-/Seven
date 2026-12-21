import { Container, Rectangle, Texture } from 'pixi.js'
import { mapPictureIds, showsAt, type MapData, type MapLayer, type ObjectLayerData, type Tileset } from '@shared/maps'
import { DEFAULT_PIVOT, findSpriteSlice, insetSliceRect, parseSpriteRef } from '@shared/spriteAtlas'
import { useData } from '../../store/data'
import { layerTypeOf } from '../../components/maps/layerTypes'
import '../../components/maps/layers'
import type { AssetManager } from '../engine/AssetManager'
import type { PaintContext, PictureSprite } from './paint'

const ID_MASK = 0x1fffffff

function tilesetFor(sets: Tileset[], id: number): Tileset | undefined {
  let found: Tileset | undefined
  for (const t of sets) if (t.first <= id && (!found || t.first > found.first)) found = t
  return found
}

export class MapView {
  readonly root = new Container()
  private ids: string[] = []
  private frames = new Map<number, Texture | null>()
  private spriteFrames = new Map<string, PictureSprite | null>()
  private zoned: { layer: MapLayer; view: Container }[] = []

  private constructor(
    readonly map: MapData,
    private assets: AssetManager
  ) {}

  static async load(map: MapData, assets: AssetManager, object: (target: Container, layer: ObjectLayerData) => void): Promise<MapView> {
    const view = new MapView(map, assets)
    // Deduplicate parent asset IDs so multiple `<assetId>#<spriteId>` objects share one GPU texture
    view.ids = [...new Set(mapPictureIds(map).map((id) => (id.startsWith('data:') ? id : parseSpriteRef(id).assetId)).filter(Boolean))]
    const textures = await assets.useAll(view.ids)
    const ctx: PaintContext = {
      map,
      textures,
      object,
      tile: (gid) => view.frame(gid, textures),
      picture: (ref) => view.picture(ref, textures),
      paint: (layers) => view.paint(layers, ctx)
    }
    view.root.addChild(view.paint(map.layers, ctx))
    return view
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
    const id = gid & ID_MASK
    const known = this.frames.get(id)
    if (known !== undefined) return known
    const set = tilesetFor(this.map.tilesets, id)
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
    for (const layer of layers) {
      const painter = layerTypeOf(layer)?.paint
      if (!layer.visible || !painter) continue
      const view = new Container()
      view.position.set(layer.offset.x, layer.offset.y)
      view.alpha = layer.opacity
      view.addChild(painter(layer, ctx))
      if (layer.zoom.min !== null || layer.zoom.max !== null) this.zoned.push({ layer, view })
      root.addChild(view)
    }
    return root
  }

  zoomed(zoom: number): void {
    for (const z of this.zoned) z.view.visible = showsAt(z.layer, zoom)
  }

  destroy(): void {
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
