import { Children, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

const MOST = 3

/** Up to three pictures held like a hand of cards; inside a `LightCard` they spread when it is lit. */
export function CardFan({ className, children }: { className?: string; children: ReactNode }) {
  const held = Children.toArray(children).slice(0, MOST)
  const middle = (held.length - 1) / 2
  return (
    <div className={cn('card-fan', className)}>
      {held.map((card, i) => (
        <span key={i} style={{ '--fan': i - middle, '--fan-drop': Math.abs(i - middle), zIndex: i } as CSSProperties}>
          {card}
        </span>
      ))}
    </div>
  )
}
