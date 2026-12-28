import { TOKEN_RING, TokenFace, tokenPx } from '../TokenLayer'
import { useViewZoom } from '../../space/viewZoom'
import type { StampBrush } from '../AtlasToolDock'

/** People held by the Stamp tool: drawn as the token they will become, centred on the pointer, with how many. */
export function HeldCast({ brush, mapSize }: { brush: StampBrush; mapSize: number }) {
  const zoom = useViewZoom()
  const px = tokenPx(mapSize, zoom)
  return (
    <div style={{ width: px, transform: `scale(${1 / zoom}) translate(-50%, -50%)` }} className="relative flex flex-col items-center gap-1 [transform-origin:0_0]">
      <TokenFace image={brush.image} name={brush.name} px={px} ring={TOKEN_RING} />
      {brush.count > 1 && <span className="absolute -right-2 -top-2 border border-accent bg-accent px-1 font-data text-[10px] font-bold text-on-accent">×{brush.count}</span>}
    </div>
  )
}
