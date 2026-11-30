import type { MouseEvent } from 'react'
import { recordHealth } from '@shared/game/components'
import type { PlaceVisitor } from '@shared/maps'
import { useGameCatalog } from '../game/useGameCatalog'
import { SheetPortrait } from '../data/SheetPortrait'
import { HpBar } from './HpBar'

export function PresenceMarkers({ visitors, onMenu }: { visitors: PlaceVisitor[]; onMenu?: (e: MouseEvent, visitor: PlaceVisitor) => void }) {
  const catalog = useGameCatalog()
  return (
    <>
      {visitors.map((v) => {
        const hp = recordHealth(v.game, catalog)
        return (
          <span key={v.sheet} data-keep title={hp ? `${v.name} · HP ${hp.cur}/${hp.max}` : v.name} onContextMenu={onMenu && ((e) => onMenu(e, v))} className="pointer-events-auto flex w-5 flex-col gap-px">
            <SheetPortrait image={v.image} className="h-5 w-5 border-secondary-ink" />
            {hp && <HpBar hp={hp} thin />}
          </span>
        )
      })}
    </>
  )
}
