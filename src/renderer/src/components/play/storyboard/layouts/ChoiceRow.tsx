import { Dices, Lock } from 'lucide-react'
import type { StoryScrollChoice } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { AssetMedia } from '../../../pictures/AssetMedia'

/**
 * One pickable Story Scroll option: optional thumbnail art, check/chance badge, and component gate icon.
 * Never spoils `outcomeText` before the player commits to the choice.
 */
export function ChoiceRow({
  choice,
  index,
  disabled,
  tone = 'slate',
  onPick
}: {
  choice: StoryScrollChoice
  index: number
  disabled?: boolean
  tone?: 'slate' | 'page'
  onPick: () => void
}) {
  const hasCheck = Boolean(choice.checkId && (choice.dc ?? 0) > 0)
  const hasChance = !hasCheck && Boolean(choice.chancePercent && choice.chancePercent > 0)

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      title={choice.requireComponent ? `Requires ${choice.requireComponent}` : undefined}
      className={cn(
        'group flex items-center gap-3 text-left transition-all cursor-pointer',
        tone === 'page'
          ? 'border-b border-line/25 px-2 py-2 hover:border-accent/60 hover:bg-accent/5'
          : 'shell-slate border-l-2 border-l-accent/75 px-4 py-2.5 hover:-translate-y-0.5 hover:border-l-accent'
      )}
    >
      {choice.image ? (
        <AssetMedia id={choice.image} className="h-10 w-10 shrink-0 object-cover" />
      ) : (
        <span className="shrink-0 font-data text-[11px] font-bold text-accent/80">{index + 1}.</span>
      )}
      <span className="min-w-0 flex-1 font-serif text-[14px] font-medium text-ink group-hover:text-accent">
        {choice.label}
      </span>
      {choice.requireComponent && <Lock className="h-3 w-3 shrink-0 text-faint" />}
      {hasCheck && (
        <span className="inline-flex shrink-0 items-center gap-1 font-data text-[10.5px] font-bold text-secondary-ink">
          <Dices className="h-3.5 w-3.5" />
          {choice.checkId} DC {choice.dc}
        </span>
      )}
      {hasChance && (
        <span className="inline-flex shrink-0 items-center gap-1 font-data text-[10.5px] font-bold text-secondary-ink">
          <Dices className="h-3.5 w-3.5" />
          {choice.chancePercent}%
        </span>
      )}
    </button>
  )
}
