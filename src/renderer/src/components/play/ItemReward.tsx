import { useState } from 'react'
import { Gift } from 'lucide-react'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { Button } from '../ui'
import { GameArtTile } from '../../game/ui'
import { engine } from '../../lib/ipc'
import { useBusy } from '../../lib/useBusy'
import { toast } from '../../store/toasts'
import { useGameDefs } from '../game/useGameDefs'

export function ItemReward({ sheet, item, count, gold, onTaken }: { sheet: string; item: string; count: number; gold: number; onTaken?: () => void }) {
  const items = useGameDefs(ITEM_TEMPLATES).list ?? []
  const [busy, run] = useBusy()
  const [taken, setTaken] = useState(false)
  const found = items.find((i) => i.id === item)
  const name = found?.name ?? item
  const description = found?.notes ?? ''
  const image = typeof found?.values.image === 'string' ? found.values.image : ''

  const take = () =>
    void run(async () => {
      const got = await engine('game.giveItem', { sheet, item, count, gold })
      toast.success('Taken', [got.given ? `${got.given} × ${name}` : '', got.gold ? `${got.gold} gold` : ''].filter(Boolean).join(', ') || 'Nothing fitted in the bag.')
      setTaken(true)
      onTaken?.()
    }, 'Could not take it')

  return (
    <div className="flex items-center gap-3 border border-line/50 tone-panel-40 p-3 text-[13.5px]">
      {item && <GameArtTile image={image} label={name} category="item" size="sm" count={count} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {item && (
          <span className="font-semibold text-ink">
            <span className="font-data text-accent">{count} ×</span> {name}
          </span>
        )}
        {description && <p className="m-0 line-clamp-2 text-[11.5px] leading-snug text-dim">{description}</p>}
        {gold > 0 && (
          <span className="text-[12.5px]">
            <span className="font-data font-semibold text-accent">{gold}</span> gold
          </span>
        )}
        {!item && !gold && <span className="text-faint">Nothing here.</span>}
      </div>
      <Button variant="primary" icon={<Gift />} disabled={busy || taken || (!item && !gold)} onClick={take}>
        {taken ? 'Taken' : 'Take'}
      </Button>
    </div>
  )
}
