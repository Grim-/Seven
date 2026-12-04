import { Dices, Lock } from 'lucide-react'
import type { StoryScrollChoice } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { Markdown } from '../../../chat/Markdown'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { hideTip, showTip } from '../../../ui/TooltipHost'

/**
 * One pickable story option: its own art, its check badge, and its detailed outcome held in a tooltip
 * rather than spilled into the page.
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
  const detail = choice.outcomeText?.trim()

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      onPointerEnter={(e) =>
        detail &&
        showTip(
          e.currentTarget,
          choice.label,
          <div className="flex max-w-xs flex-col gap-1.5">
            {choice.image && (
              <AssetMedia id={choice.image} className="h-24 w-full object-cover" />
            )}
            <div className="font-serif text-[12px] italic leading-relaxed">
              <Markdown text={detail} />
            </div>
          </div>,
          'top'
        )
      }
      onPointerLeave={() => hideTip()}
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
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-serif text-[14px] font-medium text-ink group-hover:text-accent">{choice.label}</span>
        {detail && <span className="font-ui text-[10px] text-faint">Hover for what it leads to</span>}
      </span>
      {choice.requireComponent && (
        <Lock className="h-3 w-3 shrink-0 text-faint" />
      )}
      {hasCheck && (
        <span className="inline-flex shrink-0 items-center gap-1 font-data text-[10.5px] font-bold text-secondary-ink">
          <Dices className="h-3.5 w-3.5" />
          {choice.checkId} DC {choice.dc}
        </span>
      )}
    </button>
  )
}
