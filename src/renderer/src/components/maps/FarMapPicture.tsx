import { chunkPictureSize } from '@shared/mapLayers'
import type { MapSpace } from '@shared/maps'
import { boxPlace } from '../space/boxFrame'
import { useViewZoom } from '../space/viewZoom'
import { AssetMedia } from '../pictures/AssetMedia'

/** Whether a space is seen from far enough out to show its far picture in place of its tiles. */
export const showsFarPicture = (map: MapSpace, zoom: number): boolean => Boolean(map.farPicture) && chunkPictureSize(zoom, map.tile) !== null

/** A space's own picture of itself, laid over what it shows (`FarPicture.box`) when the space is seen from afar. */
export function FarMapPicture({ map }: { map: MapSpace }) {
  const zoom = useViewZoom()
  if (!map.farPicture || !showsFarPicture(map, zoom)) return null
  return (
    <div className="pointer-events-none absolute" style={boxPlace(map.farPicture.box)}>
      <AssetMedia id={map.farPicture.image} className="h-full w-full object-fill" usedBy={map.name} />
    </div>
  )
}
