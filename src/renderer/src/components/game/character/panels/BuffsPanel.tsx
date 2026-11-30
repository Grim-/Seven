import { X } from 'lucide-react'
import { Buffs } from '@shared/game/components'
import { BUFF_TEMPLATES } from '@shared/game/defs'
import { GameArtTile, GamePanel } from '../../../../game/ui'
import { BrowsePick, type BrowseOption } from '../../../ui/BrowsePick'
import { hideTip, showTip } from '../../../ui/TooltipHost'
import { buffMeta } from '../../../play/screens/gameMeta'
import { buffTip } from '../../../play/screens/itemTip'
import { useGameDefs } from '../../useGameDefs'
import { gameTime } from './time'
import { registerComponentPanel, type PanelProps } from './registry'

function BuffsPanel({ comp, catalog, changed }: PanelProps<Buffs>) {
  const defs = useGameDefs(BUFF_TEMPLATES).list ?? []
  const options: BrowseOption[] = defs.map((d) => ({
    value: d.id,
    label: d.name,
    group: 'Buffs',
    note: d.notes || undefined
  }))

  return (
    <GamePanel
      title="Active Buffs"
      aside={comp.held.length ? `${comp.held.length} active` : 'none'}
      action={
        options.length > 0 ? (
          <BrowsePick
            value={null}
            options={options}
            placeholder="+ Apply buff"
            onChange={(id) => {
              const def = id ? catalog.template(BUFF_TEMPLATES, id) : null
              if (def && comp.apply(def, null)) changed()
            }}
            className="min-w-[9rem]"
          />
        ) : undefined
      }
      bodyClassName="p-2.5"
    >
      {comp.held.length === 0 ? (
        <span className="font-ui text-[11.5px] text-faint">No active buffs or status effects.</span>
      ) : (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {comp.held.map((b) => {
            const meta = buffMeta(b, catalog)
            const label = defs.find((d) => d.id === b.id)?.name ?? meta.label
            const description = meta.description || defs.find((d) => d.id === b.id)?.notes || ''
            const tip = buffTip(b, catalog)
            return (
              <div
                key={b.uid}
                onMouseEnter={(e) => showTip(e.currentTarget, label, tip.body, 'top')}
                onMouseLeave={() => hideTip('component')}
                className="flex items-start gap-2 border border-line/45 tone-panel-40 px-2 py-1.5 text-[12px] hover:border-accent/60"
              >
                <GameArtTile image={meta.image} label={label} category="buff" size="xs" count={b.stacks} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-ink">{label}</span>
                    {b.stacks > 1 && (
                      <span className="border border-accent/40 tone-panel-60 px-1 font-data text-[10px] font-bold text-accent">
                        ×{b.stacks}
                      </span>
                    )}
                    <span className="ml-auto shrink-0 font-ui text-[10.5px] text-dim">{gameTime(b.remaining)}</span>
                  </div>
                  {description && (
                    <p className="m-0 line-clamp-2 text-[10.5px] leading-snug text-dim">{description}</p>
                  )}
                </div>
                <button
                  type="button"
                  title="Remove buff"
                  onClick={() => {
                    hideTip('component')
                    comp.removeBuff(b)
                    changed()
                  }}
                  className="ml-0.5 text-faint hover:text-alert cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </GamePanel>
  )
}

registerComponentPanel(Buffs.type, { Panel: BuffsPanel })
