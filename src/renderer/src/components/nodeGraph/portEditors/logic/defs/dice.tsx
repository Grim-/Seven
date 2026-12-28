import { Dices } from 'lucide-react'
import { diceRangeLabel, parseDiceFormula } from '@shared/graphTypes/dice'
import { cn } from '../../../../../lib/cn'
import { InlineEdit } from '../../../../ui'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../registry'

function readDiceFormula(spec: PortEditorProps['spec'], value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.round(value))
  const shown = shownValue(spec)
  if (shown?.kind === 'dice') return shown.formula
  if (shown?.kind === 'string') return shown.value
  return '2d6'
}

/** Rich inline editor for Dice Roll expressions (`2d6`, `1d8+3`, or flat `10`) with live min–max range readout. */
function DicePortEditor({ spec, value, onChange, wide }: PortEditorProps) {
  const current = readDiceFormula(spec, value)
  const range = diceRangeLabel(current)
  const valid = range !== null

  return (
    <div className={cn('flex items-center gap-1', wide ? 'w-full' : 'w-36')}>
      <div
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1 border tone-well-60 px-1.5',
          valid ? 'border-tint-cyan/45' : 'border-alert/60',
          wide ? 'h-7' : 'h-6'
        )}
      >
        <Dices className={cn('h-3 w-3 shrink-0', valid ? 'text-tint-cyan' : 'text-alert')} />
        <InlineEdit
          value={current}
          placeholder="2d6"
          onSave={(next) => {
            const trimmed = next.trim()
            const parsed = parseDiceFormula(trimmed)
            onChange(parsed ? parsed.normalized : trimmed || '1d6')
          }}
          className="min-w-0 flex-1 font-data text-[11px] text-ink"
        />
        {range && (
          <span
            className="shrink-0 font-data text-[9px] text-dim"
            title={`Rolls between ${range}`}
          >
            {range}
          </span>
        )}
      </div>
    </div>
  )
}

registerPortEditor({
  id: 'dice',
  component: DicePortEditor,
  readDefault: (spec) => readDiceFormula(spec, undefined)
})
