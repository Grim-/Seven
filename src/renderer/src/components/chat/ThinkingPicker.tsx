import { useMemo } from 'react'
import { Brain, ChevronDown } from 'lucide-react'
import { THINKING_LEVELS, type ThinkingLevel } from '@shared/types'
import { THINKING_OVERRIDE, useChatOverride } from '../../lib/chatOverride'
import { THINKING_HINTS, thinkingLabel } from '../../lib/thinking'
import { BrowseList, Popover, type BrowseOption } from '../ui'
import { cn } from '../../lib/cn'
import { useModels, modelReasons } from '../../store/models'
import { ThinkingSelect } from './ThinkingSelect'

export function ThinkingPicker() {
  const { agent, value, ready, set } = useChatOverride(THINKING_OVERRIDE)
  const model = useModels((s) => s.list.find((m) => m.id === agent?.modelId))
  if (!agent || !ready) return null
  const reasons = modelReasons(model)
  return (
    <ThinkingSelect
      value={value}
      fallback={agent.thinking ? thinkingLabel(agent.thinking) : "the model's setting"}
      {...(reasons === false
        ? { hint: `${model?.name ?? 'This model'} does not reason, so a thinking level changes nothing here.` }
        : {})}
      onChange={set}
    />
  )
}

/** Compact inline header button for switching thinking level (Off / Minimal / Low / Medium / High / XHigh / Max) right from any chat view. */
export function ThinkingChip({ className }: { className?: string }) {
  const { agent, value, ready, set } = useChatOverride(THINKING_OVERRIDE)
  const options = useMemo<BrowseOption[]>(
    () =>
      THINKING_LEVELS.map((l) => ({
        value: l,
        label: thinkingLabel(l),
        group: 'Thinking effort',
        note: THINKING_HINTS[l]
      })),
    []
  )
  if (!agent || !ready) return null
  const effective = value ?? agent.thinking ?? null
  const label = effective ? thinkingLabel(effective) : 'Auto'
  const overridden = value !== null

  return (
    <Popover
      title="Thinking effort for this chat"
      side="bottom"
      align="end"
      className="w-72 p-2"
      triggerClassName={cn(
        'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] transition-colors cursor-pointer',
        overridden
          ? 'border-accent/60 bg-accent/10 text-accent hover:border-accent'
          : 'border-line/55 tone-well-40 text-dim hover:border-accent/60 hover:text-ink',
        className
      )}
      trigger={
        <>
          <Brain className="h-3 w-3 shrink-0" />
          <span className="truncate">{label}</span>
          <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
        </>
      }
    >
      {(close) => (
        <BrowseList
          options={options}
          value={value}
          searchable={false}
          clearLabel={`Default (${agent.thinking ? thinkingLabel(agent.thinking) : "model's setting"})`}
          onClear={
            overridden
              ? () => {
                  set(null)
                  close()
                }
              : undefined
          }
          onPick={(next) => {
            set(next as ThinkingLevel)
            close()
          }}
        />
      )}
    </Popover>
  )
}
