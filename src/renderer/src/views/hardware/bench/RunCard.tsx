import { Copy, RotateCw, Trash2 } from 'lucide-react'
import type { BenchResult, BenchRun } from '@shared/types'
import { BENCH_AXES, benchTestKind, type BenchAxisDef, type BenchTestKind } from '@shared/bench'
import { AlertBox, Eyebrow, IconActions, Panel, StatusBadge, TraitChips, openMenu, type MenuItem, type Tone } from '../../../components/ui'
import { formatRelative } from '../../../lib/format'
import { copyText } from '../../../lib/notify'
import { ResultRow } from './ResultRow'
import { DEFAULT_REPETITIONS, settingChips } from './format'
import { pickedOf, pickedOfResult, type Picked } from './picked'

const KINDS: { kind: BenchTestKind | null; label: string }[] = [
  { kind: 'writing', label: 'Writing' },
  { kind: 'reading', label: 'Reading' },
  { kind: null, label: 'Combined' }
]

const PHASE: Record<BenchRun['phase'], { tone: Tone; label: string } | null> = {
  running: { tone: 'busy', label: 'Running' },
  done: null,
  stopped: { tone: 'warn', label: 'Stopped' },
  failed: { tone: 'error', label: 'Failed' }
}

const valuesOf = (axis: BenchAxisDef, results: BenchResult[]) => new Set(results.map((r) => axis.read?.(r) ?? null).filter((v) => v !== null))

/**
 * One run, laid out by what it compared: the settings every test shared once at the top, then for writing
 * and reading each, only the settings that changed between tests, with the fastest marked.
 */
export function RunCard({ run, onReuse, onRemove }: { run: BenchRun; onReuse: (picked: Picked) => void; onRemove: () => void }) {
  const readable = BENCH_AXES.filter((a) => a.read)
  const sweptAxes = readable.filter((a) => !a.perTest && valuesOf(a, run.results).size > 1)
  const shared = run.results[0] ? settingChips(run.results[0], readable.filter((a) => !a.perTest && !sweptAxes.includes(a))) : []
  const phase = PHASE[run.phase]

  const items: MenuItem[] = [
    { label: 'New run from this', icon: <RotateCw />, onSelect: () => onReuse(pickedOf(run.axes)) },
    { label: 'Copy command', icon: <Copy />, onSelect: () => void copyText(`llama-bench ${run.args.join(' ')}`, 'Command copied') },
    { label: '', separator: true },
    { label: 'Remove', icon: <Trash2 />, danger: true, onSelect: onRemove }
  ]

  return (
    <div onContextMenu={(e) => openMenu(e, 'Run', items)}>
      <Panel
        title={sweptAxes.length ? sweptAxes.map((a) => a.label).join(' × ') : 'One setting'}
        meta={[formatRelative(run.startedAt), `${run.axes.repetitions ?? DEFAULT_REPETITIONS} repeats`, run.buildLabel].filter(Boolean).join(' · ')}
        actions={
          <>
            {phase && (
              <StatusBadge tone={phase.tone} title={run.error ?? undefined}>
                {phase.label}
              </StatusBadge>
            )}
            <IconActions items={items} />
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {shared.length > 0 && <TraitChips traits={shared} />}
          {!run.results.length && <AlertBox>{run.error ?? 'Ended before any test finished.'}</AlertBox>}
          {KINDS.map(({ kind, label }) => {
            const results = run.results.filter((r) => benchTestKind(r) === kind)
            if (!results.length) return null
            const varied = readable.filter((a) => valuesOf(a, results).size > 1)
            const fastest = Math.max(0, ...results.map((r) => r.tokensPerSecond ?? 0))
            return (
              <section key={label} className="flex flex-col">
                <Eyebrow className="mb-1">{label}</Eyebrow>
                {results.map((r, i) => (
                  <ResultRow
                    key={i}
                    result={r}
                    varied={varied}
                    fastest={fastest}
                    best={results.length > 1 && r.tokensPerSecond === fastest}
                    onMenu={(e) => {
                      e.stopPropagation()
                      openMenu(e, 'Test', [{ label: 'New run from these settings', icon: <RotateCw />, onSelect: () => onReuse(pickedOfResult(run, r)) }, ...items.slice(1)])
                    }}
                  />
                ))}
              </section>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
