import type { ReactNode, Ref } from 'react'
import { interactionPoint, type InteractionKey } from '@shared/game/components/InteractionPoint'
import type { ComponentDef } from '@shared/game/core'
import type { MenuEvent } from '../ui/ContextMenu'
import type { TokenVisitor } from '@shared/maps'
import type { Point, Size } from '@shared/shapes'
import { showName } from '@shared/ids'
import { cn } from '../../lib/cn'
import { useViewZoom } from '../space/viewZoom'
import { useSpaceDrag } from '../space/useSpaceDrag'
import { SheetPortrait } from '../data/SheetPortrait'
import { useVfx } from '../vfx'
import { HpBar } from './HpBar'

export function tokenPoint(token: MapToken, action: InteractionKey = 'approach'): Point {
  return interactionPoint(token.at, [...(token.visitor.game?.comps ?? []), ...(token.interactionPoints ?? [])], action)
}

export interface MapToken {
  interactionPoints?: ComponentDef[]
  being?: string
  visitor: TokenVisitor
  at: Point
}

export interface TokenHandlers {
  mine?: string | null
  onPick?: (token: MapToken, e: MenuEvent) => void
  onMenu?: (token: MapToken, e: MenuEvent) => void
  onMove?: (token: string, at: Point) => void
}

const SMALLEST = 40

function snapTokenPoint(raw: Point, snapTile: Size | undefined, alt: boolean): Point {
  const snap = Boolean(snapTile) !== alt
  if (!snap) return { x: Math.round(raw.x), y: Math.round(raw.y) }
  const w = snapTile?.w ?? 32
  const h = snapTile?.h ?? 32
  return {
    x: Math.round((Math.floor(raw.x / w) + 0.5) * w),
    y: Math.round((Math.floor(raw.y / h) + 0.5) * h)
  }
}

function Token({ token, handlers, mapSize, snapTile }: { token: MapToken; handlers: TokenHandlers; mapSize: number; snapTile?: Size }) {
  const zoom = useViewZoom()
  const px = tokenPx(mapSize, zoom)
  const drag = useSpaceDrag<'move'>(
    Boolean(handlers.onMove),
    (d) =>
      handlers.onMove?.(
        token.visitor.token,
        snapTokenPoint({ x: token.at.x + d.delta.x / zoom, y: token.at.y + d.delta.y / zoom }, snapTile, d.alt)
      ),
    (e) => handlers.onPick?.(token, e)
  )
  const livePt = drag.live
    ? snapTokenPoint({ x: token.at.x + drag.live.delta.x / zoom, y: token.at.y + drag.live.delta.y / zoom }, snapTile, drag.live.alt)
    : token.at
  const v = token.visitor
  const isMine = v.sheet === handlers.mine
  if (v.hidden && !isMine && !handlers.onMove) return null
  const vfxRef = useVfx<HTMLSpanElement>([`token:${v.token}`, v.sheet ? `sheet:${v.sheet}` : null, v.agent ? `agent:${v.agent}` : null])
  return (
    <div
      data-hit
      title={v.hp ? `${showName(v.name)} · HP ${v.hp.cur}/${v.hp.max}` : showName(v.name)}
      onPointerDown={drag.begin('move')}
      onPointerMove={drag.move}
      onPointerUp={drag.end}
      onPointerCancel={drag.cancel}
      onClick={(e) => !handlers.onMove && handlers.onPick?.(token, e)}
      onContextMenu={(e) => handlers.onMenu?.(token, e)}
      style={{ left: livePt.x, top: livePt.y, width: px, transform: `scale(${1 / zoom}) translate(-50%, -50%)` }}
      className={cn(
        'pointer-events-auto absolute flex flex-col items-center gap-1 [transform-origin:0_0]',
        handlers.onMove ? 'cursor-grab' : 'cursor-pointer',
        v.hidden && 'opacity-40'
      )}
    >
      <TokenFace
        image={v.image}
        name={v.name}
        px={px}
        ring={
          isMine
            ? 'border-accent'
            : v.disposition === 'hostile'
              ? 'border-alert'
              : v.disposition === 'friendly'
                ? 'border-ok'
                : v.agent
                  ? 'border-tint-purple'
                  : TOKEN_RING
        }
        badge={isMine ? 'YOU' : v.disposition === 'hostile' ? 'FOE' : undefined}
        faceRef={vfxRef}
      >
        {v.hp && <HpBar hp={v.hp} thin className="w-full" />}
      </TokenFace>
    </div>
  )
}

/** A token's border when it is no one's in particular. */
export const TOKEN_RING = 'border-secondary-ink'

/** The size a map's tokens are drawn at, in map pixels. */
export const tokenSizeOf = (map: { tile: { w: number } }): number => map.tile.w * 2

/** A token's on-screen size: its map size at the zoom, never smaller than can be read. */
export const tokenPx = (mapSize: number, zoom: number): number => Math.max(SMALLEST, mapSize * zoom)

/** How a VTT token looks: circular portrait medallion with outer dark contrast halo, role ring, bars, and nameplate. */
export function TokenFace({
  image,
  name,
  px,
  ring,
  badge,
  faceRef,
  children
}: {
  image?: string | null
  name: string
  px: number
  ring: string
  badge?: string
  faceRef?: Ref<HTMLSpanElement>
  children?: ReactNode
}) {
  return (
    <>
      <span
        ref={faceRef}
        style={{ width: px, height: px }}
        className="relative block rounded-full p-[2px] tone-bg-90 shadow-[0_6px_16px_color-mix(in_srgb,var(--color-shade)_80%,transparent)]"
      >
        <SheetPortrait
          image={image ?? null}
          usedBy={`The map token ${showName(name)}`}
          className={cn('h-full w-full overflow-hidden rounded-full border-[2.5px] object-cover', ring)}
        />
        {badge && (
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 border border-bg bg-accent px-1 font-label text-[8px] font-bold caps-8 text-on-accent">
            {badge}
          </span>
        )}
      </span>
      {children}
      <span className="max-w-[160px] truncate border border-line/60 tone-panel-90 px-1.5 py-0.5 font-ui text-[11px] font-semibold text-ink shadow-panel">
        {showName(name)}
      </span>
    </>
  )
}

export function TokenLayer({
  tokens,
  handlers,
  mapSize,
  snapTile
}: {
  tokens: MapToken[]
  handlers: TokenHandlers
  mapSize: number
  snapTile?: Size
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[22]">
      {tokens.map((t) => (
        <Token key={t.visitor.token} token={t} handlers={handlers} mapSize={mapSize} snapTile={snapTile} />
      ))}
    </div>
  )
}
