import { useMemo } from 'react'
import { chunkPictureSize } from '@shared/mapLayers'
import type { MapSpace } from '@shared/maps'
import { parseSpriteRef } from '@shared/spriteAtlas'
import { assetUrl, useAsset } from '../../store/data'
import { useImageLoad } from '../../lib/useLoadedImages'
import { boxPlace } from '../space/boxFrame'
import { useViewZoom } from '../space/viewZoom'
import { AssetMedia } from '../pictures/AssetMedia'
import { useMapAssetGate } from './MapLoadGate'

/** Whether a space is seen from far enough out to show its far picture in place of its tiles. */
export const showsFarPicture = (map: MapSpace, zoom: number): boolean => Boolean(map.farPicture) && chunkPictureSize(zoom, map.tile) !== null

/** A space's own picture of itself, laid over what it shows (`FarPicture.box`) when the space is seen from afar. */
export function FarMapPicture({ map }: { map: MapSpace }) {
  const zoom = useViewZoom()
  const shown = Boolean(map.farPicture) && showsFarPicture(map, zoom)
  const imageId = shown ? (map.farPicture?.image ?? '') : ''
  const isDataUri = imageId.startsWith('data:')
  const asset = useAsset(shown && imageId && !isDataUri ? imageId : '', map.name)
  const url = useMemo(() => {
    if (!shown || !imageId) return ''
    if (isDataUri) return imageId
    if (asset?.kind === 'image') {
      parseSpriteRef(imageId)
      return assetUrl(asset)
    }
    return ''
  }, [shown, imageId, isDataUri, asset])
  const urls = useMemo(() => (url ? [url] : []), [url])
  const { images, failed } = useImageLoad(urls)
  const settled = !shown || !imageId || (!isDataUri && asset === null) || (asset !== undefined && asset?.kind !== 'image') || Boolean(url && (images[url] || failed[url]))
  useMapAssetGate(`far:${map.id}:${map.space}`, shown, settled)

  if (!map.farPicture || !shown) return null
  return (
    <div className="pointer-events-none absolute" style={boxPlace(map.farPicture.box)}>
      <AssetMedia id={map.farPicture.image} className="h-full w-full object-fill" usedBy={map.name} />
    </div>
  )
}
