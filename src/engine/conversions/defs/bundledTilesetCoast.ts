import path from 'node:path'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { data } from '../../data/hub'
import { bundledTilesetPicture } from '../../maps/defaultTileset'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/**
 * The bundled tileset's marked picture when its blend data sets no coast (marked before a tileset named its coast).
 * A coast set since is never touched.
 */
function pending(): { asset: AssetMeta; atlas: SpriteAtlasMeta } | null {
  const { asset, atlas } = bundledTilesetPicture()
  const blend = asset?.atlas?.blend
  const coast = atlas.blend?.coast
  if (!asset?.atlas || !blend || blend.coast || !coast) return null
  return { asset, atlas: { ...asset.atlas, blend: { ...blend, coast } } }
}

registerConversion({
  id: 'bundled-tileset-coast-v1',
  domain: 'bundled-tileset-coast',
  title: 'The bundled tileset names its coast',
  description:
    'Sand coast no longer looks for terrains named "Sand" or "Water"; each tileset names its own coast terrain and what it rings land against. The bundled tileset picture in your files gets the coast it ships with: Sand, against sea, deep water, fresh water and lava. Until then Sand coast does nothing on it.',
  inspect() {
    const found = pending()
    return found ? { affects: [`${found.asset.name} (coast)`] } : null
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
    if (pending()) throw new Error('Could not verify the coast on ' + found.asset.name)
    return { summary: `Set the coast on ${found.asset.name}.` }
  }
})
