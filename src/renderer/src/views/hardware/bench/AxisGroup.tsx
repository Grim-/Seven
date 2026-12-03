import type { BenchAxisDef, BenchGroup } from '@shared/bench'
import { Eyebrow, Fold, Segmented } from '../../../components/ui'
import { AxisRow } from './AxisRow'
import { paramFor, suggestFor, type BenchContext, type Picked } from './picked'
import type { BenchDraft } from './useBenchDraft'

/** One group of axes. A group with alternative ways (layers or fitting) shows the way in use and a switch. */
export function AxisGroup({ group, axes, ctx, draft }: { group: BenchGroup; axes: BenchAxisDef[]; ctx: BenchContext; draft: BenchDraft }) {
  if (!axes.length) return null
  const { picked } = draft
  const ways = (group.ways ?? []).filter((w) => w.axes.some((k) => axes.some((a) => a.key === k)))
  const way = ways.find((w) => w.axes.some((k) => picked[k]?.length)) ?? ways[0]
  const shown = way ? axes.filter((a) => way.axes.includes(a.key)) : axes

  const switchWay = (key: string) => {
    const next: Picked = { ...picked }
    for (const w of ways) for (const k of w.axes) delete next[k]
    draft.setPicked({ ...next, ...ways.find((w) => w.key === key)?.seed })
  }

  const body = (
    <div className="flex flex-col gap-2">
      {ways.length > 1 && way && <Segmented value={way.key} options={ways.map((w) => ({ value: w.key, label: w.label, hint: w.hint }))} onChange={switchWay} />}
      {shown.map((axis) => (
        <AxisRow
          key={axis.key}
          axis={axis}
          hint={paramFor(axis, ctx.params)?.hint ?? axis.hint}
          suggestions={suggestFor(axis, ctx)}
          value={picked[axis.key] ?? []}
          onChange={(v) => draft.setAxis(axis.key, v)}
        />
      ))}
    </div>
  )

  if (group.open)
    return (
      <section className="flex flex-col gap-2">
        <Eyebrow>{group.label}</Eyebrow>
        {body}
      </section>
    )
  const summary = shown.flatMap((a) => (picked[a.key]?.length ? [`${a.label} ${picked[a.key]!.join('/')}`] : [])).join(' · ')
  return (
    <Fold label={group.label} note={summary || 'defaults'}>
      <div className="pb-2 pl-5 pt-1">{body}</div>
    </Fold>
  )
}
