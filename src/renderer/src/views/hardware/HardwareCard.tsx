import { Eyebrow, Meter } from '../../components/ui'

/** One piece of hardware: what it is, and how much of it is in use right now. */
export function HardwareCard({ label, title, detail, meter }: { label: string; title: string; detail?: string; meter?: { value: number | null; text: string } }) {
  return (
    <div className="panel-box flex min-w-0 flex-col gap-2 p-3.5">
      <Eyebrow>{label}</Eyebrow>
      <span title={title} className="truncate type-title text-ink">
        {title}
      </span>
      {detail && <span className="truncate font-ui text-[12px] text-dim">{detail}</span>}
      {meter && <Meter label="In use" value={meter.value} text={meter.text} />}
    </div>
  )
}
