import path from 'node:path'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { data } from '../../data/hub'
import { bundledTilesetPicture } from '../../maps/defaultTileset'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/** The bundled tileset's marked picture when it has no blend data (marked before the sheet carried its own). */
function pending(): { asset: AssetMeta; atlas: SpriteAtlasMeta } | null {
  const { asset, atlas } = bundledTilesetPicture()
  if (!asset?.atlas || asset.atlas.blend || !atlas.blend) return null
  return { asset, atlas: { ...asset.atlas, blend: atlas.blend } }
}

registerConversion({
  id: 'bundled-tileset-blend-v1',
  domain: 'bundled-tileset-blend',
  title: 'The bundled tileset carries its blend data',
  description:
    'Tiles are no longer blended with a table built into the map generator; each tileset picture carries its own. The bundled tileset picture in your files gets the blend data it ships with, with its top row of colour swatches kept as terrain icons and never drawn as ground. Until then maps drawn with it are empty and it shows as having no blend data.',
  blocking: true,
  inspect() {
    const found = pending()
    return found ? { affects: [`${found.asset.name} (blend data)`] } : null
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
    if (pending()) throw new Error('Could not verify the blend data on ' + found.asset.name)
    return { summary: `Added the blend data to ${found.asset.name}.` }
  }
})
