import { Fragment, useMemo, type ReactNode } from 'react'
import type { Size } from '@shared/shapes'
import { chunksInView, type TileChunk } from '@shared/mapLayers/chunk'
import type { TileArea } from '@shared/mapLayers'
import { useViewArea } from './viewZoom'

interface Props {
  /** The map's tiles (`spaceArea`): its chunks may lie left of and above 0,0. */
  within: TileArea
  tile: Size
  /** Draws one (whole) chunk; only chunks on screen (and one round them) are drawn, so a chunk off screen holds nothing. */
  children: (chunk: TileChunk) => ReactNode
}

/** A layer drawn chunk by chunk, only the chunks in view. */
export function InViewChunks({ within, tile, children }: Props) {
  const area = useViewArea()
  const chunks = chunksInView(within, tile, area)
  const keys = chunks.map((c) => c.key).join(' ')
  const shown = useMemo(() => chunks, [keys])
  return (
    <>
      {shown.map((chunk) => (
        <Fragment key={chunk.key}>{children(chunk)}</Fragment>
      ))}
    </>
  )
}
