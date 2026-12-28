import { Box } from 'lucide-react'
import { MapPicture } from '../pictures/MapPicture'

/** A prop's picture for the atlas catalog, or a placeholder when it has none. */
export function AtlasPropThumb({ image, name }: { image?: string; name: string }) {
  if (!image) return <Box className="h-7 w-7 text-faint" />
  return <MapPicture image={image} alt={name} className="max-h-11 max-w-11" />
}
