import fs from 'node:fs'
import path from 'node:path'
import type { AssetMeta, BundledTileset } from '@shared/types'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import { bundledAtlas, type TilesetMetaFile } from './bundledAtlas'
import { data } from '../data/hub'
import { appFolder } from '../install/paths'
import { registerAttribution } from '../credits'

const DEFAULT_TILESET_META = 'terrain-map-v7.tileset.json'

/**
 * The bundled sheet's picture in Seven's files: the one its data marks as the bundled sheet (`atlas.bundledSheet`),
 * or null when there is none. `unmarked` lists pictures with the very same file but no mark, added before pictures
 * were marked; the `bundled-tileset-terrain-v2` conversion marks them. `atlas` is what the sheet's data gives it.
 */
export function bundledTilesetPicture(): { asset: AssetMeta | null; unmarked: AssetMeta[]; atlas: SpriteAtlasMeta; imagePath: string } {
  const found = findBundledTileset()
  if (!found) throw new Error(`Bundled map tileset "${DEFAULT_TILESET_META}" could not be found.`)
  const images = data.assets.list().filter((a) => a.kind === 'image')
  const asset = images.find((a) => a.atlas?.bundledSheet === found.meta.name) ?? null
  const size = fs.statSync(found.imagePath).size
  let bundledBytes: Buffer | undefined
  const sameFile = (a: AssetMeta): boolean => {
    const file = data.assets.filePath(a)
    if (fs.statSync(file, { throwIfNoEntry: false })?.size !== size) return false
    return fs.readFileSync(file).equals((bundledBytes ??= fs.readFileSync(found.imagePath)))
  }
  const unmarked = asset ? [] : images.filter((a) => !a.atlas?.bundledSheet && sameFile(a))
  return { asset, unmarked, atlas: bundledAtlas(found.meta), imagePath: found.imagePath }
}

registerAttribution({
  id: 'lpc-terrains',
  name: '[LPC] Terrains',
  category: 'Map Art',
  license: 'CC-BY-SA 4.0 / 3.0',
  url: 'https://opengameart.org/content/lpc-terrains',
  usedFor: 'Default terrain tileset (terrain-map-v7.png) used by the map generator in Seven.',
  attribution:
    '"[LPC] Terrains" by bluecarrot16, Lanea Zimmerman (Sharm), Daniel Eddeland (Daneeklu), Richard Kettering (Jetrel), Zachariah Husiar (Zabin), Hyptosis, Casper Nilsson, Buko Studios, Nushio, ZaPaper, billknye, William Thompson, caeles, Redshrike, Bertram, and Rayane Félix (RayaneFLX).\n\nSource: https://opengameart.org/content/lpc-terrains\nLicensed under CC-BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/) and CC-BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).',
  source: 'maps:default-tileset'
})

function mapsResourceDirs(): string[] {
  return [
    process.resourcesPath ? path.join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'maps') : '',
    process.resourcesPath ? path.join(process.resourcesPath, 'resources', 'maps') : '',
    process.resourcesPath ? path.join(process.resourcesPath, 'maps') : '',
    path.join(appFolder(), 'resources', 'maps'),
    path.join(process.cwd(), 'resources', 'maps')
  ].filter(Boolean)
}

function pngDimensions(filePath: string): { w: number; h: number } | null {
  try {
    const fd = fs.openSync(filePath, 'r')
    try {
      const buf = Buffer.alloc(24)
      const read = fs.readSync(fd, buf, 0, 24, 0)
      if (read < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return null
  }
}

function findBundledTileset(): { dir: string; meta: TilesetMetaFile; imagePath: string } | null {
  for (const dir of mapsResourceDirs()) {
    const metaPath = path.join(dir, DEFAULT_TILESET_META)
    if (!fs.existsSync(metaPath)) continue
    const raw = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<TilesetMetaFile>
    if (!raw.name || !raw.image || !raw.tileWidth || !raw.tileHeight) continue
    const imagePath = path.join(dir, raw.image)
    if (!fs.existsSync(imagePath)) continue
    return { dir, meta: raw as TilesetMetaFile, imagePath }
  }
  return null
}

export function ensureDefaultMapTileset(overrideAssetId?: string | null): BundledTileset | null {
  if (overrideAssetId) {
    const custom = data.assets.list().find((a) => a.id === overrideAssetId)
    if (custom && custom.kind === 'image') {
      const atlas = custom.atlas
      if (!atlas?.tileSize) throw new Error(`The default tileset picture ${custom.name} has no tile size: slice it as a grid first.`)
      const tw = Math.max(8, Math.round(atlas.tileSize.w))
      const th = Math.max(8, Math.round(atlas.tileSize.h))
      const margin = Math.max(0, Math.round(atlas?.margin ?? 0))
      const spacing = Math.max(0, Math.round(atlas?.spacing ?? 0))
      const dims = pngDimensions(data.assets.filePath(custom))
      let columns = dims ? Math.max(1, Math.floor((dims.w - margin * 2 + spacing) / (tw + spacing))) : 1
      let rows = dims ? Math.max(1, Math.floor((dims.h - margin * 2 + spacing) / (th + spacing))) : 1
      if (!dims && atlas?.sprites.length) {
        const maxX = Math.max(...atlas.sprites.map((s) => s.x + s.w))
        const maxY = Math.max(...atlas.sprites.map((s) => s.y + s.h))
        columns = Math.max(1, Math.floor((maxX - margin * 2 + spacing) / (tw + spacing)))
        rows = Math.max(1, Math.floor((maxY - margin * 2 + spacing) / (th + spacing)))
      }
      const count = Math.max(1, columns * rows)
      return {
        asset: custom,
        name: custom.name.replace(/\.[^.]+$/, '') || 'Default Tileset',
        tile: { w: tw, h: th },
        columns,
        count,
        margin,
        spacing,
        ...(atlas?.bleedInset ? { bleedInset: atlas.bleedInset } : {}),
        ...(atlas?.wangAssetId ? { wangAssetId: atlas.wangAssetId, resolver: 'wang-4corner' } : {})
      }
    }
  }

  const found = findBundledTileset()
  if (!found) throw new Error(`Bundled map tileset "${DEFAULT_TILESET_META}" could not be found.`)
  const { meta, imagePath } = found
  const margin = meta.margin ?? 0
  const spacing = meta.spacing ?? 0
  let columns = meta.columns ?? 0
  let count = meta.tileCount ?? 0
  if (!columns || !count) {
    const dims = pngDimensions(imagePath)
    if (dims) {
      if (!columns) columns = Math.floor((dims.w - margin * 2 + spacing) / (meta.tileWidth + spacing))
      if (!count) {
        const rows = Math.floor((dims.h - margin * 2 + spacing) / (meta.tileHeight + spacing))
        count = columns * rows
      }
    }
  }
  const picture = bundledTilesetPicture()
  if (!picture.asset && picture.unmarked.length) {
    throw new Error('The bundled map tileset in your files needs its data conversion first: run "The bundled tileset says what it is" from the data conversions.')
  }
  const asset =
    picture.asset ?? data.assets.setAtlas(data.assets.register(imagePath, { tool: null, sessionId: null, original: imagePath }).id, picture.atlas)
  return {
    asset,
    name: meta.name,
    tile: { w: meta.tileWidth, h: meta.tileHeight },
    columns,
    count,
    margin,
    spacing,
    resolver: 'wang-4corner'
  }
}
