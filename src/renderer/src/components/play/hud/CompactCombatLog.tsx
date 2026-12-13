import { memo, useEffect, useRef, useState } from 'react'
import { useGameState } from '../state/gameStateStore'
import { SlateContainer } from '../../entries/EntrySlate'
import { VirtualList, type VirtualListHandle } from '../../ui'
import { cn } from '../../../lib/cn'

export interface CompactCombatLogProps {
  className?: string
  defaultExpanded?: boolean
}

const LOG_STYLES: Record<string, { border: string; actor: string }> = {
  turn: { border: 'border-accent bg-accent/5', actor: 'text-accent' },
  damage: { border: 'border-alert bg-alert/5', actor: 'text-alert' },
  heal: { border: 'border-ok bg-ok/5', actor: 'text-ink' },
  parley: { border: 'border-tint-purple bg-tint-purple/5', actor: 'text-tint-purple' },
  attack: { border: 'border-tint-cyan bg-tint-cyan/5', actor: 'text-tint-cyan' }
}

const DEFAULT_LOG_STYLE = { border: 'border-line/40', actor: 'text-ink' }

const CombatLogRow = memo(function CombatLogRow({
  round,
  actorName,
  text,
  type
}: {
  round: number
  actorName: string
  text: string
  type: string
}) {
  const style = LOG_STYLES[type] ?? DEFAULT_LOG_STYLE
  return (
    <div className={cn('flex items-start gap-1.5 border-l-2 py-0.5 pl-2 transition-colors', style.border)}>
      <span className="shrink-0 font-ui text-[9px] text-faint">[R{round}]</span>
      <strong className={cn('shrink-0 font-semibold', style.actor)}>{actorName}:</strong>
      <span className="text-ink/80">{text}</span>
    </div>
  )
})

export function CompactCombatLog({
  className,
  defaultExpanded = false
}: CompactCombatLogProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const battle = useGameState((s) => s.battle)
  const scrollRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<VirtualListHandle>(null)

  const logs = battle?.logs ?? []

  useEffect(() => {
    if (expanded && logs.length > 0) {
      listRef.current?.scrollToIndex(logs.length - 1, { align: 'end' })
    }
  }, [expanded, logs.length])

  if (!battle && logs.length === 0) {
    return null
  }

  const latest = logs[logs.length - 1]
  const subtitle = latest ? `[R${latest.round}] ${latest.actorName}: ${latest.text}` : 'Awaiting tactical actions...'

  return (
    <SlateContainer
      title="Combat Log"
      tag={battle ? `R${battle.round}` : 'LOG'}
      subtitle={!expanded ? subtitle : undefined}
      expanded={expanded}
      onToggleExpand={() => setExpanded((v) => !v)}
      className={cn('pointer-events-auto font-ui', expanded ? 'w-[420px]' : 'w-[340px]', className)}
    >
      <div
        ref={scrollRef}
        className="flex h-56 flex-col overflow-y-auto p-2 text-[10px] leading-relaxed text-dim select-text"
      >
        {logs.length === 0 ? (
          <div className="flex h-full items-center justify-center text-faint">
            No combat entries recorded yet.
          </div>
        ) : (
          <VirtualList
            ref={listRef}
            count={logs.length}
            scroller={scrollRef}
            estimate={22}
            gap={4}
            overscan={12}
            keyOf={(i) => logs[i].id}
          >
            {(i) => {
              const entry = logs[i]
              return <CombatLogRow round={entry.round} actorName={entry.actorName} text={entry.text} type={entry.type} />
            }}
          </VirtualList>
        )}
      </div>
    </SlateContainer>
  )
}
