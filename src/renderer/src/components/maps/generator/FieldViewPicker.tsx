import { ChevronDown, Map as MapIcon } from 'lucide-react'
import type { MapValue } from '@shared/graphTypes'
import { cn } from '../../../lib/cn'
import { Popover } from '../../ui'
import { FieldThumb } from './FieldThumb'

const TILE = 'flex w-[76px] flex-col items-center gap-1 border p-1 cursor-pointer'

/**
 * Swatch picker for one channel of a Map, shown as fixed-size thumbnail tiles.
 * With `noneLabel`, offers a "none" tile first (e.g. the normal map view in the preview).
 */
export function FieldViewPicker({
  map,
  value,
  onChange,
  noneLabel
}: {
  map: MapValue | null
  value: string | null
  onChange: (next: string | null) => void
  noneLabel?: string
}) {
  const names = map ? Object.keys(map.channels) : []
  const current = value && names.includes(value) ? value : null
  const tileClass = (active: boolean) =>
    cn(TILE, active ? 'border-accent bg-accent/12' : 'border-line/50 hover:border-accent/60')

  return (
    <Popover
      disabled={names.length === 0}
      align="end"
      className="shell-slate max-w-[340px] p-1.5"
      title="Pick which field to view"
      trigger={
        <span className="inline-flex h-5 items-center gap-1 border border-line/50 px-1.5 font-data text-[9.5px] text-dim hover:text-ink">
          {current ?? noneLabel ?? names[0] ?? '—'}
          <ChevronDown className="h-3 w-3" />
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-wrap gap-1">
          {noneLabel && (
            <button
              type="button"
              className={tileClass(current === null)}
              onClick={() => {
                onChange(null)
                close()
              }}
            >
              <span className="flex h-12 w-12 items-center justify-center border border-line/50 bg-bg">
                <MapIcon className="h-5 w-5 text-dim" />
              </span>
              <span className="w-full truncate text-center font-data text-[9.5px] text-ink">{noneLabel}</span>
            </button>
          )}
          {map &&
            names.map((name) => (
              <button
                key={name}
                type="button"
                className={tileClass(current === name)}
                onClick={() => {
                  onChange(name)
                  close()
                }}
              >
                <FieldThumb values={map.channels[name]} width={map.width} height={map.height} />
                <span className="w-full truncate text-center font-data text-[9.5px] text-ink">{name}</span>
              </button>
            ))}
        </div>
      )}
    </Popover>
  )
}
