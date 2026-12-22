import { cn } from '../../lib/cn'
import { AssetMedia } from './AssetMedia'

/** True for a picture held inline (a cropped tile) or by address, not as a Seven picture. */
export const isDirectPicture = (image: string): boolean => image.startsWith('data:') || image.startsWith('http') || image.includes('/')

/** A map picture: a Seven picture or atlas frame, or an inline one such as a cropped tile. */
export function MapPicture({ image, className, alt = '' }: { image: string; className?: string; alt?: string }) {
  if (isDirectPicture(image)) return <img src={image} alt={alt} draggable={false} className={cn('object-contain [image-rendering:pixelated]', className)} />
  return <AssetMedia id={image} className={cn('object-contain [image-rendering:pixelated]', className)} />
}
