import { Fragment, useRef, type MouseEvent, type ReactNode } from 'react'
import { useElementSize } from '../../lib/useElementSize'
import { Expand } from './Expand'
import { LightCard } from './LightCard'

export interface ExpandingTile {
  key: string
  title: string
  face: ReactNode
  /** What opens under the tile's row; without it the tile just does `onPress`. */
  drawer?: () => ReactNode
  onPress?: () => void
  onMenu?: (e: MouseEvent) => void
}

const GAP = 10

/** Picture tiles where pressing one smoothly opens its drawer right under its own row, one at a time. */
export function ExpandingTiles({ tiles, openKey, onOpen, min = 150 }: { tiles: ExpandingTile[]; openKey: string | null; onOpen: (key: string | null) => void; min?: number }) {
  const { ref, width } = useElementSize<HTMLDivElement>()
  const drawer = useRef<HTMLDivElement>(null)
  const cols = Math.max(1, Math.floor((width + GAP) / (min + GAP)))
  const rows = Array.from({ length: Math.ceil(tiles.length / cols) }, (_, i) => tiles.slice(i * cols, (i + 1) * cols))

  return (
    <div ref={ref} className="flex flex-col">
      {width > 0 &&
        rows.map((row) => {
          const open = row.find((t) => t.key === openKey && t.drawer)
          return (
            <Fragment key={row[0].key}>
              <div className="grid gap-2.5 pb-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {row.map((t) => (
                  <LightCard
                    key={t.key}
                    tilt
                    on={t === open}
                    aria-expanded={t.drawer ? t === open : undefined}
                    title={t.title}
                    onContextMenu={t.onMenu}
                    onPress={() => (t.drawer ? onOpen(t === open ? null : t.key) : t.onPress?.())}
                    className="tone-well-60"
                  >
                    {t.face}
                  </LightCard>
                ))}
              </div>
              <Expand open={Boolean(open)} id={open?.key} onOpened={() => drawer.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}>
                <div ref={open ? drawer : undefined} className="mb-2.5 border-l-2 border-accent bg-accent/[0.05] p-3">
                  {open?.drawer?.()}
                </div>
              </Expand>
            </Fragment>
          )
        })}
    </div>
  )
}
