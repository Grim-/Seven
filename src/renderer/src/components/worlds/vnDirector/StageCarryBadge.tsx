import { ArrowRight, Plus } from 'lucide-react'
import type { LineStageInfo, StageSlotSide } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'

/** Short slot label: left → L, back_center → BC. */
export function slotShort(side: StageSlotSide): string {
  return side
    .split('_')
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

const slotWords = (side: StageSlotSide): string => side.replace('_', ' ')

/**
 * Where a line's speaker stands and how they look, marked as an explicit change on this line (solid accent, with
 * enter/move arrows) or carried forward from earlier lines (faint, dashed). `showExpression` adds the expression chip.
 */
export function StageCarryBadge({ info, showExpression = true }: { info: LineStageInfo; showExpression?: boolean }) {
  if (!info.side) return null
  const explicit = info.sideSource === 'set' || info.enters || info.moves
  const sideTip = info.enters
    ? `Enters at ${slotWords(info.side)} on this line`
    : info.moves
      ? `Moves to ${slotWords(info.side)} on this line`
      : info.sideSource === 'set'
        ? `Set to ${slotWords(info.side)} on this line`
        : info.sideSource === 'held'
          ? `Holding ${slotWords(info.side)} from an earlier line`
          : `Cast default slot (${slotWords(info.side)})`
  const exprSet = info.expressionSource === 'set'
  const exprShown = showExpression && info.expression && (exprSet || info.expressionSource === 'held')
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      {exprShown && (
        <span
          title={exprSet ? `Expression set here: ${info.expression}` : `Holding expression: ${info.expression}`}
          className={cn(
            'max-w-[52px] truncate px-1 font-ui text-[8.5px] leading-[14px]',
            exprSet ? 'border border-accent/60 bg-accent/15 text-accent' : 'border border-dashed border-line/50 text-faint italic'
          )}
        >
          {info.expression}
        </span>
      )}
      <span
        title={sideTip}
        className={cn(
          'inline-flex h-[14px] items-center gap-px px-0.5 font-label text-[8.5px] font-bold',
          explicit ? 'border border-accent/60 bg-accent/15 text-accent' : 'border border-dashed border-line/50 text-faint'
        )}
      >
        {info.enters && <Plus className="h-2 w-2" />}
        {info.moves && !info.enters && <ArrowRight className="h-2 w-2" />}
        {slotShort(info.side)}
      </span>
    </span>
  )
}
