import { useEffect, useRef, type ReactNode } from 'react'
import { findSpriteSlice, insetSliceRect, parseSpriteRef, type SpriteSlice } from '@shared/spriteAtlas'
import type { AssetMeta } from '@shared/types'
import { acquireAtlasImage } from '../../lib/atlasTexturePool'
import { cn } from '../../lib/cn'
import { assetUrl, useAsset, useCachedThumbUrl } from '../../store/data'
import { MissingFile } from './MissingFile'

/** Renders a single non-destructive sprite slice directly from its parent atlas's shared pooled texture. */
export function SpriteSliceCanvas({
  asset,
  slice,
  bleedInset = 0,
  className,
  onSettled
}: {
  asset: AssetMeta
  slice: SpriteSlice
  bleedInset?: number
  className?: string
  /** Optional callback fired once the atlas image has been drawn onto the canvas. */
  onSettled?: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const settledRef = useRef(onSettled)
  settledRef.current = onSettled
  const url = assetUrl(asset)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !url) {
      settledRef.current?.()
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      settledRef.current?.()
      return
    }
    let alive = true
    const release = acquireAtlasImage(url, (img) => {
      if (!alive) return
      const { sx, sy, sw, sh } = insetSliceRect(slice, bleedInset)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
      settledRef.current?.()
    })
    return () => {
      alive = false
      release()
    }
  }, [url, slice.x, slice.y, slice.w, slice.h, bleedInset])

  return (
    <canvas
      ref={canvasRef}
      width={Math.max(1, slice.w)}
      height={Math.max(1, slice.h)}
      aria-label={slice.name}
      className={cn('object-contain [image-rendering:pixelated]', className)}
    />
  )
}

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
  const { spriteId } = parseSpriteRef(id)
  const asset = useAsset(id, usedBy)
  const imgSrc = useCachedThumbUrl(spriteId ? undefined : asset, thumb)

  if (asset?.kind === 'image') {
    if (spriteId) {
      const slice = findSpriteSlice(asset.atlas, spriteId)
      if (!slice) return <MissingFile label="Missing sprite" className={className} />
      return <SpriteSliceCanvas asset={asset} slice={slice} bleedInset={asset.atlas?.bleedInset ?? 0} className={className} />
    }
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
