import { cn } from '../../../../lib/cn'
import { Popover } from '../../../ui'
import { MaterialTile } from './MaterialTilesContext'

export interface PresetCard {
  id: string
  label: string
  description: string
  /** Materials the preset paints, shown as a strip of real tiles; without them the card shows its description. */
  materials?: readonly string[]
}

function MaterialStrip({ materials, size }: { materials: readonly string[]; size: number }) {
  return (
    <span className="flex shrink-0">
      {[...new Set(materials)].map((id) => (
        <span key={id} className="overflow-hidden" style={{ width: size, height: size }}>
          <MaterialTile materialId={id} size={size} />
        </span>
      ))}
    </span>
  )
}

/** Swatch trigger + popover of preset cards, each showing the materials it paints. */
export function PresetCardPicker({
  cards,
  value,
  title,
  onChange,
  dense = false
}: {
  cards: readonly PresetCard[]
  value: string
  title: string
  onChange: (id: string) => void
  /** Small enough for a node's port row. */
  dense?: boolean
}) {
  const current = cards.find((c) => c.id === value)
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[300px] p-2"
      title={title}
      trigger={
        <span
          title={current?.description}
          className={cn(
            'inline-flex w-full cursor-pointer items-center gap-2 border border-line/55 tone-well-70 px-1.5 hover:border-accent',
            dense ? 'h-5' : 'h-8'
          )}
        >
          <span className="min-w-0 flex-1 truncate font-ui text-[11px] font-semibold text-ink">{current?.label ?? value}</span>
          {current?.materials && <MaterialStrip materials={current.materials} size={14} />}
        </span>
      }
    >
      {(close) => (
        <div className="flex max-h-80 flex-col gap-1.5 overflow-y-auto pr-0.5 font-ui">
          {cards.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.description}
              onClick={() => {
                onChange(c.id)
                close()
              }}
              className={cn(
                'flex cursor-pointer flex-col items-start gap-1 border p-1.5 text-left transition-colors',
                c.id === value ? 'border-accent bg-accent/18 text-ink' : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
              )}
            >
              <span className="text-[11px] font-semibold">{c.label}</span>
              {c.materials ? (
                <MaterialStrip materials={c.materials} size={22} />
              ) : (
                <span className="text-[10px] leading-snug text-dim">{c.description}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
