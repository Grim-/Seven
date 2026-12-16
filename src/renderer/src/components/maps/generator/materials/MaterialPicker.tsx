import { useExtensions } from '../../../../lib/useExtensions'
import { cn } from '../../../../lib/cn'
import { Popover } from '../../../ui'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import type { ParamControlProps } from '../../../canvasEditor/paramControls'
import { MaterialTile } from './MaterialTilesContext'

/** Swatch trigger + popover of fixed-size material tiles (each drawn as its mapped terrain). */
export function MaterialPicker({ value, label, onChange, compact }: ParamControlProps & { compact?: boolean }) {
  const materials = useExtensions(mapGenMaterialRegistry)
  const current = materials.find((m) => m.id === value)
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[332px] p-2"
      title={`Pick ${label.toLowerCase()}`}
      trigger={
        <span
          title={current?.description}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1.5 border border-line/55 tone-well-70 hover:border-accent',
            compact ? 'h-7 px-1' : 'h-8 w-full px-1.5'
          )}
        >
          <span className="h-5 w-5 shrink-0 overflow-hidden border border-line/50">
            <MaterialTile materialId={value} size={20} />
          </span>
          <span className="min-w-0 truncate font-ui text-[11px] font-semibold text-ink">{current?.label ?? (value || 'Preset’s own')}</span>
        </span>
      }
    >
      {(close) => (
        <div className="grid max-h-72 grid-cols-[repeat(5,56px)] gap-1.5 overflow-y-auto pr-0.5 font-ui">
          {materials.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.description}
              onClick={() => {
                onChange(m.id)
                close()
              }}
              className={cn(
                'flex w-[56px] cursor-pointer flex-col items-center gap-0.5 border p-1 transition-colors',
                m.id === value
                  ? 'border-accent bg-accent/18 text-ink'
                  : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
              )}
            >
              <span className="h-10 w-10 overflow-hidden">
                <MaterialTile materialId={m.id} size={40} />
              </span>
              <span className="w-full truncate text-center text-[9px] font-semibold">{m.label}</span>
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
