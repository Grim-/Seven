import { MissingFile } from './MissingFile'
import type { ReactNode } from 'react'
import { assetUrl, useAsset, useCachedThumbUrl } from '../../store/data'
import { cn } from '../../lib/cn'

export function AssetMedia({
  id,
  className,
  fallback,
  usedBy,
  autoPlay = false,
  thumb
}: {
  id: string
  className?: string
  fallback?: ReactNode
  usedBy?: string
  autoPlay?: boolean
  /** Optional thumbnail width in px for grids/lists (resized & memory-cached so scrolling never reloads). */
  thumb?: number
}) {
  const asset = useAsset(id, usedBy)
  const imgSrc = useCachedThumbUrl(asset, thumb)
  if (asset?.kind === 'image') {
    if (!imgSrc) return <div className={cn('tone-panel-60', className)} />
    return <img src={imgSrc} alt={asset.name} loading="lazy" decoding="async" draggable={false} className={cn('object-cover', className)} />
  }
  if (asset?.kind === 'video') {
    return (
      <video
        src={assetUrl(asset)}
        muted
        autoPlay={autoPlay}
        loop={autoPlay}
        playsInline={autoPlay}
        preload={autoPlay ? 'auto' : 'metadata'}
        className={cn('object-cover', className)}
      />
    )
  }
  if (asset === null) return <MissingFile label="Missing picture" className={className} />
  if (fallback !== undefined) return <>{fallback}</>
  return <div className={cn('flex items-center justify-center tone-panel-60 font-label text-[10px] caps text-faint', className)}>{asset?.name ?? ''}</div>
}
