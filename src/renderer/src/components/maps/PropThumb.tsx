import { Box } from 'lucide-react'
import { cn } from '../../lib/cn'
import { assetUrl, useAsset } from '../../store/data'

/** How wide the picture is asked for in pixels: every thumbnail is smaller, and a prop's own file can be very big. */
const THUMB_PX = 128

/** A prop's picture at a fixed size, or a placeholder when it has none. */
export function PropThumb({ image, name, sizeClass = 'h-10 w-10' }: { image?: string; name: string; sizeClass?: string }) {
  const isDirect = Boolean(image && (image.startsWith('data:') || image.startsWith('http') || image.includes('/')))
  const asset = useAsset(isDirect ? '' : image ?? '')
  const src = isDirect ? image : asset ? assetUrl(asset, THUMB_PX) : ''
  if (!src) {
    return (
      <div className={cn('flex shrink-0 items-center justify-center border border-line/50 tone-well-80 text-faint', sizeClass)}>
        <Box className="h-4 w-4" />
      </div>
    )
  }
  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden', sizeClass)}>
      <img src={src} alt={name} className="max-h-full max-w-full object-contain [image-rendering:pixelated]" />
    </div>
  )
}
