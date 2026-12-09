import { registerStageLayout } from '../layouts'
import { TitleContinueHint, type TitleCardProps } from './titleCardParts'

/** Book chapter opener: the subtitle as a large ornamental numeral line, the title in serif beneath. */
function ChapterTitle({ title, subtitle, caption }: TitleCardProps) {
  return (
    <div className="relative z-10 flex max-w-2xl flex-col items-center gap-3">
      <div className="flex items-center gap-3">
        <span className="h-px w-16 bg-accent/60" />
        <span className="font-display text-[13px] font-bold caps-14 text-accent">{subtitle || 'Chapter'}</span>
        <span className="h-px w-16 bg-accent/60" />
      </div>
      <h1 className="font-serif text-[44px] italic leading-tight text-ink drop-shadow-sm">{title}</h1>
      {caption && <p className="max-w-lg pt-2 font-serif text-[15px] leading-relaxed text-ink/80">{caption}</p>}
      <TitleContinueHint />
    </div>
  )
}

registerStageLayout(
  { kind: 'title_card', id: 'chapter', label: 'Chapter', description: 'Book chapter opener with ornamental rules', order: 1 },
  ChapterTitle
)
