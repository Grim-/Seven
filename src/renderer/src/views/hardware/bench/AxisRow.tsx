import type { BenchAxisDef } from '@shared/bench'
import { InfoTip, ToggleChips } from '../../../components/ui'

export function AxisRow({ axis, hint, suggestions, value, onChange }: { axis: BenchAxisDef; hint: string; suggestions: string[]; value: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-2 phone:grid-cols-1 phone:gap-1">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate type-label text-dim">{axis.label}</span>
        <InfoTip title={`${axis.label} (${axis.flag})`} text={hint || axis.flag} />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <ToggleChips options={suggestions.map((v) => ({ value: v }))} value={value} onChange={onChange} custom={{ placeholder: '+', numeric: axis.numeric }} />
        {!value.length && <span className="font-ui text-[11px] text-faint">default</span>}
      </span>
    </div>
  )
}
