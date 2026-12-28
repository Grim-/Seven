import path from 'node:path'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { data } from '../../data/hub'
import { bundledTilesetPicture } from '../../maps/defaultTileset'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/**
 * Pictures added from the bundled sheet before pictures were marked: the bundled file with no bundled mark. Each gets
 * the mark and the sheet's tile terrain, keeping its own grid and slices. A marked picture is never touched again, so
 * terrain painted on it later stays.
 */
function pending(): { asset: AssetMeta; atlas: SpriteAtlasMeta }[] {
  const { unmarked, atlas } = bundledTilesetPicture()
  return unmarked.map((a) => ({ asset: a, atlas: { ...atlas, ...a.atlas, tileTerrain: atlas.tileTerrain, terrainDefault: atlas.terrainDefault, bundledSheet: atlas.bundledSheet } }))
}

registerConversion({
  id: 'bundled-tileset-terrain-v2',
  domain: 'bundled-tileset-terrain',
  title: 'The bundled tileset says what it is',
  description:
    "The bundled map tileset picture in your files (found by its file, not its name) is marked as the bundled sheet, and its tiles get their terrain: water tiles water, every other tile land, as the sheet now ships with. Run it before making maps: until then map making stops rather than add a second copy of the picture.",
  blocking: true,
  inspect() {
    const found = pending()
    return found.length ? { affects: found.map((p) => `${p.asset.name} (bundled mark and tile terrain)`) } : null
  },
  collectBackup() {
    return pending().map((p) => {
      const file = data.assets.metaFile(p.asset.id)
      return { name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) }
    })
  },
  apply() {
    const found = pending()
    for (const p of found) data.assets.setAtlas(p.asset.id, p.atlas)
    if (pending().length) throw new Error('Could not verify the bundled tileset pictures.')
    return { summary: `Marked ${found.length} bundled tileset picture${found.length === 1 ? '' : 's'} and named their tiles' terrain.` }
  }
})
