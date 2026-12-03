import { Check } from 'lucide-react'
import type { BenchBest, BenchPick } from '@shared/types'
import { ActionBar, Eyebrow, Panel, SegmentBar, TraitChips, openMenu, type MenuItem } from '../../../components/ui'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { useModels } from '../../../store/models'
import { settingChips, speed } from './format'

function BestStat({ label, pick, chat, turns }: { label: string; pick: BenchPick | null; chat: number | null; turns: number }) {
  const reached = pick?.tokensPerSecond && chat !== null ? chat / pick.tokensPerSecond : null
  return (
    <div className="flex min-w-0 flex-col gap-1.5 border border-line/50 tone-panel-40 p-3">
      <Eyebrow>{label}</Eyebrow>
      {pick ? (
        <>
          <span className="font-data tabular-nums">
            <span className="text-[22px] text-accent">{speed(pick.tokensPerSecond)}</span>
            <span className="text-[12px] text-faint"> tok/s{pick.stddev !== null ? ` ±${pick.stddev.toFixed(1)}` : ''}</span>
          </span>
          <TraitChips traits={settingChips(pick)} />
        </>
      ) : (
        <span className="font-ui text-[12px] text-faint">Not measured</span>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-1" title="Real replies carry a full prompt and tools, which a benchmark does not">
        <span className="flex items-baseline gap-2 font-ui text-[11.5px] text-dim">
          <span>{turns ? `In chats (${turns})` : 'In chats'}</span>
          <span className="ml-auto font-data text-ink/85">{chat === null ? 'none yet' : `${speed(chat)} tok/s`}</span>
        </span>
        {reached !== null && <SegmentBar value={Math.min(1, reached)} segments={16} thin />}
      </div>
    </div>
  )
}

/** What the benchmarks and the real replies each say is fastest for a model, and a way to use it. */
export function BestCard({ best, onOpen }: { best: BenchBest; onOpen?: () => void }) {
  const setConfig = useModels((s) => s.setConfig)
  const use = (pick: BenchPick) =>
    void setConfig(best.modelId, Object.fromEntries(pick.settings.map((s) => [s.key, s.value])))
      .then(() => toast.success(`${best.modelName} updated`, pick.settings.map((s) => `${s.label} ${s.value}`).join(', ')))
      .catch(failed(`Could not change ${best.modelName}'s settings`))

  const offer = (label: string, pick: BenchPick | null): MenuItem[] =>
    pick?.settings.length ? [{ label, icon: <Check />, hint: pick.settings.map((s) => `${s.label} ${s.value}`).join(', '), onSelect: () => use(pick) }] : []
  const differ = JSON.stringify(best.writing?.settings) !== JSON.stringify(best.reading?.settings)
  const items: MenuItem[] = [
    ...(onOpen ? [{ label: 'Open', onSelect: onOpen }] : []),
    ...offer(differ ? 'Use the writing settings' : 'Use these settings', best.writing),
    ...(differ ? offer('Use the reading settings', best.reading) : [])
  ]

  return (
    <div onContextMenu={(e) => openMenu(e, best.modelName, items)}>
      <Panel title={onOpen ? <button type="button" onClick={onOpen} className="hover:text-accent">{best.modelName}</button> : 'Best on this machine'} meta={`${best.runs} run${best.runs === 1 ? '' : 's'}${best.stale ? ` · ${best.stale} from another build or machine left out` : ''}`}>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
            <BestStat label="Writing" pick={best.writing} chat={best.chat?.genPerSecond ?? null} turns={best.chat?.turns ?? 0} />
            <BestStat label="Reading" pick={best.reading} chat={best.chat?.promptPerSecond ?? null} turns={best.chat?.turns ?? 0} />
          </div>
          {best.note && <p className="font-ui text-[12px] text-accent">{best.note}</p>}
          {items.length > 0 && <ActionBar row items={items} />}
        </div>
      </Panel>
    </div>
  )
}
