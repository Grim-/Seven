import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { fitNear } from '../../../lib/fitNear'
import { GameArtTile } from '../../../game/ui/GameArtTile'
import { RowList } from '../../../game/ui/RowList'
import type { ThingCard } from './thingCard'

const CURSOR = 18

export function ThingHoverCard({ card }: { card: ThingCard | null }) {
  const box = useRef<HTMLDivElement>(null)
  const size = useRef<DOMRect | null>(null)
  const pointer = useRef({ x: -1000, y: -1000 })
  const frame = useRef(0)

  const place = (): void => {
    frame.current = 0
    const el = box.current
    if (!el || !size.current) return
    const at = fitNear(new DOMRect(pointer.current.x, pointer.current.y, CURSOR, CURSOR), size.current, 'bottom', 'start')
    el.style.transform = `translate(${at.left}px, ${at.top}px)`
  }

  useEffect(() => {
    if (!card) return
    const move = (e: PointerEvent): void => {
      pointer.current = { x: e.clientX, y: e.clientY }
      if (!frame.current) frame.current = requestAnimationFrame(place)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [card])

  useLayoutEffect(() => {
    size.current = box.current ? box.current.getBoundingClientRect() : null
    place()
  }, [card])

  if (!card) return null
  return createPortal(
    <div ref={box} className="shell-slate pointer-events-none fixed left-0 top-0 z-30 flex w-64 flex-col gap-2 p-3">
      <div className="flex items-start gap-2.5">
        {card.image ? <GameArtTile image={card.image} label={card.title} size="sm" /> : null}
        <div className="min-w-0 flex-1">
          <div className="font-display truncate text-[15px] font-bold text-ink">{card.title}</div>
          {card.subtitle ? <div className="line-clamp-2 text-[12px] italic text-dim">{card.subtitle}</div> : null}
        </div>
      </div>
      {card.text ? <p className="line-clamp-4 text-[12px] leading-snug text-dim">{card.text}</p> : null}
      {card.rows.length ? <RowList rows={card.rows} /> : null}
      {card.verbs.length ? (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-ui text-[11px] text-accent">
          {card.verbs.map((verb) => (
            <span key={verb}>{verb}</span>
          ))}
        </div>
      ) : null}
    </div>,
    document.body
  )
}
