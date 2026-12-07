import { LayoutGrid } from 'lucide-react'
import type { ResolvedStageSlots, StageSlotSide } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { Popover } from '../../ui/Popover'

const SLOT_SHORT_LABEL: Record<StageSlotSide, string> = {
  left: 'Left',
  center: 'Center',
  right: 'Right',
  back_left: 'Back L',
  back_center: 'Back C',
  back_right: 'Back R'
}

const BACK_ROW: readonly { side: StageSlotSide; label: string }[] = [
  { side: 'back_left', label: 'Back L' },
  { side: 'back_center', label: 'Back C' },
  { side: 'back_right', label: 'Back R' }
]

const FRONT_ROW: readonly { side: StageSlotSide; label: string }[] = [
  { side: 'left', label: 'Left' },
  { side: 'center', label: 'Center' },
  { side: 'right', label: 'Right' }
]

/**
 * Visual 2×3 spatial stage position picker popup (Back/Crowd row + Front/Main row).
 * Replaces cramped 1-letter slot strips with an intuitive mini stage floor grid.
 */
export function StageSlotGridPicker({
  value,
  slots,
  onChange,
  side = 'top',
  align = 'start',
  compact = false
}: {
  value: StageSlotSide
  slots?: ResolvedStageSlots | null
  onChange: (next: StageSlotSide) => void
  side?: 'top' | 'bottom'
  align?: 'start' | 'end'
  compact?: boolean
}) {
  return (
    <Popover
      side={side}
      align={align}
      className="w-56 p-2"
      trigger={
        <span
          title={`Stage position: ${SLOT_SHORT_LABEL[value]} (click to pick on stage grid)`}
          className={cn(
            'inline-flex items-center gap-1 border border-line/55 tone-well-70 font-ui font-semibold text-dim hover:border-accent hover:text-accent cursor-pointer',
            compact ? 'h-5 px-1.5 text-[9.5px]' : 'h-6 px-2 text-[10px]'
          )}
        >
          <LayoutGrid className="h-3 w-3 shrink-0 text-accent" />
          <span>{SLOT_SHORT_LABEL[value]}</span>
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <span className="font-label text-[8.5px] font-bold caps-10 text-accent">Stage Position</span>
            <span className="font-ui text-[9px] text-faint">Click a spot</span>
          </div>

          {/* Visual Mini-Stage Grid */}
          <div className="flex flex-col gap-1 border border-line/45 tone-well-80 p-1.5">
            <span className="font-label text-[7.5px] font-bold caps-10 text-faint">Back / Crowd Row</span>
            <div className="grid grid-cols-3 gap-1">
              {BACK_ROW.map((cell) => {
                const active = value === cell.side
                const occupant = slots?.[cell.side]
                return (
                  <button
                    key={cell.side}
                    type="button"
                    onClick={() => {
                      onChange(cell.side)
                      close()
                    }}
                    className={cn(
                      'flex h-10 flex-col items-center justify-center gap-0.5 border px-1 text-center transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent text-on-accent'
                        : occupant
                          ? 'border-tint-cyan/55 bg-tint-cyan/12 text-ink hover:border-accent'
                          : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                    )}
                  >
                    <span className="font-ui text-[9.5px] font-bold leading-none">{cell.label}</span>
                    {occupant && !active && (
                      <span className="max-w-full truncate font-ui text-[8px] text-tint-cyan">
                        {occupant.speakerName || 'Occupied'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <span className="mt-0.5 font-label text-[7.5px] font-bold caps-10 text-faint">Front / Main Stage</span>
            <div className="grid grid-cols-3 gap-1">
              {FRONT_ROW.map((cell) => {
                const active = value === cell.side
                const occupant = slots?.[cell.side]
                return (
                  <button
                    key={cell.side}
                    type="button"
                    onClick={() => {
                      onChange(cell.side)
                      close()
                    }}
                    className={cn(
                      'flex h-12 flex-col items-center justify-center gap-0.5 border px-1 text-center transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent text-on-accent'
                        : occupant
                          ? 'border-tint-cyan/55 bg-tint-cyan/12 text-ink hover:border-accent'
                          : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                    )}
                  >
                    <span className="font-ui text-[10px] font-bold leading-none">{cell.label}</span>
                    {occupant && !active && (
                      <span className="max-w-full truncate font-ui text-[8px] text-tint-cyan">
                        {occupant.speakerName || 'Occupied'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </Popover>
  )
}
