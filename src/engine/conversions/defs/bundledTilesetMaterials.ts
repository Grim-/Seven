import path from 'node:path'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { data } from '../../data/hub'
import { bundledTilesetPicture } from '../../maps/defaultTileset'
import { readBytes } from '../../util/fs'
import { dataRoot } from '../../util/paths'
import { registerConversion } from '../registry'

/**
 * The bundled tileset's marked picture when it is missing any of the material links the bundled sheet ships with
 * (either before materials were linked on the tileset, or after new bundled materials were added). Existing links
 * are kept untouched; only missing shipped links are filled in.
 */
function pending(): { asset: AssetMeta; atlas: SpriteAtlasMeta; missing: string[] } | null {
  const { asset, atlas } = bundledTilesetPicture()
  const shipped = atlas.materialTerrains
  if (!asset?.atlas || !shipped) return null
  const current = asset.atlas.materialTerrains ?? {}
  const missing = Object.keys(shipped).filter((id) => !current[id])
  if (!missing.length) return null
  const merged = { ...current }
  for (const id of missing) merged[id] = shipped[id]
  return { asset, atlas: { ...asset.atlas, materialTerrains: merged }, missing }
}

registerConversion({
  id: 'bundled-tileset-materials-v2',
  domain: 'bundled-tileset-materials',
  title: 'The bundled tileset links its materials',
  description:
    'Map generator materials (grass, rock, sea, loam, basalt, toxic/arcane water, chasms…) draw from the terrains linked on the tileset picture. The bundled tileset picture in your files gets any missing shipped material links while keeping any links you already set.',
  blocking: true,
  inspect() {
    const found = pending()
    return found
      ? { affects: [`${found.asset.name} (${found.missing.length} material link${found.missing.length === 1 ? '' : 's'})`] }
      : null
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
    return {
      summary: `Linked ${found.missing.length} material${found.missing.length === 1 ? '' : 's'} on ${found.asset.name}.`
    }
  }
})
