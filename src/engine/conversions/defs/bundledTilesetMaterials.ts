import path from 'node:path'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { data } from '../../data/hub'
import { bundledTilesetPicture } from '../../maps/defaultTileset'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/**
 * The bundled tileset's marked picture when it has no material links at all (marked before materials were linked
 * on the tileset). Links set since, even emptied, are never touched.
 */
function pending(): { asset: AssetMeta; atlas: SpriteAtlasMeta } | null {
  const { asset, atlas } = bundledTilesetPicture()
  if (!asset?.atlas || asset.atlas.materialTerrains) return null
  return { asset, atlas: { ...asset.atlas, materialTerrains: atlas.materialTerrains } }
}

registerConversion({
  id: 'bundled-tileset-materials-v1',
  domain: 'bundled-tileset-materials',
  title: 'The bundled tileset links its materials',
  description:
    'Map generator materials (grass, rock, sea…) no longer carry the bundled sheet’s terrain names; the tileset says which of its terrains draws each one. The bundled tileset picture in your files gets the links it ships with, the same ones materials used before. Until then generated maps draw every material as the map edge.',
  blocking: true,
  inspect() {
    const found = pending()
    return found ? { affects: [`${found.asset.name} (material links)`] } : null
  },
  collectBackup() {
    const found = pending()
    if (!found) return []
    const file = data.assets.metaFile(found.asset.id)
    return [{ name: path.relative(dataRoot, file).replace(/\\/g, '/'), data: readBytes(file) }]
  },
  apply() {
    const found = pending()
    if (!found) return { summary: 'Nothing to change.' }
    data.assets.setAtlas(found.asset.id, found.atlas)
    if (pending()) throw new Error('Could not verify the material links on ' + found.asset.name)
    return { summary: `Linked the materials on ${found.asset.name}.` }
  }
})
