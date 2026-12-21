import { Plus, X } from 'lucide-react'
import { burstsOf, type BurstRef } from '@shared/graphTypes'
import { registerPortEditor, shownValue, type PortEditorProps } from '../../../nodeGraph/portEditors'
import { Popover, ScrubNumber } from '../../../ui'

/** A Bursts port: how many bursts; click to set each burst's time and count. */
function BurstsEditor({ spec, value, onChange }: PortEditorProps) {
  const shown = shownValue(spec)
  const bursts: BurstRef[] = burstsOf(value) ?? (shown?.kind === 'bursts' ? shown.bursts : [])
  const set = (next: BurstRef[]) => onChange(next.length ? next : undefined)
  const patch = (i: number, part: Partial<BurstRef>) => set(bursts.map((b, j) => (j === i ? { ...b, ...part } : b)))
  const last = bursts[bursts.length - 1]
  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[300px] p-2"
      title={spec.label}
      trigger={
        <span title={spec.hint} className="block cursor-pointer border border-line/55 px-1.5 font-ui text-[10.5px] text-dim hover:border-accent hover:text-ink">
          {bursts.length ? bursts.map((b) => `${b.count}@${b.timeMs}ms`).join(' · ') : 'None'}
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-1">
        {bursts.map((b, i) => (
          <div key={i} className="flex items-center gap-1 border border-line/45 tone-well-60 px-1 py-0.5">
            <ScrubNumber value={b.timeMs} min={0} max={3000} step={10} unit="ms" label="At" onChange={(timeMs) => patch(i, { timeMs })} className="w-[86px]" />
            <ScrubNumber value={b.count} min={0} max={200} step={1} label="×" onChange={(count) => patch(i, { count })} className="w-[64px]" />
            <button type="button" title="Remove burst" onClick={() => set(bursts.filter((_, j) => j !== i))} className="cursor-pointer text-faint hover:text-alert">
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          type="button"
          title="Add burst"
          onClick={() => set([...bursts, { timeMs: last ? last.timeMs + 100 : 0, count: last?.count ?? 10 }])}
          className="flex h-6 w-6 cursor-pointer items-center justify-center border border-line/45 text-dim hover:border-accent hover:text-accent"
        >
          <Plus size={12} />
        </button>
      </div>
    </Popover>
  )
}

registerPortEditor({ id: 'bursts', component: BurstsEditor })
