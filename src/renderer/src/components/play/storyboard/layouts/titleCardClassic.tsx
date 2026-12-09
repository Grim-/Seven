import { registerStageLayout } from '../layouts'
import { TitleContinueHint, type TitleCardProps } from './titleCardParts'

function ClassicTitle({ title, subtitle, caption }: TitleCardProps) {
  return (
    <div className="relative z-10 flex max-w-2xl flex-col items-center gap-4">
      {subtitle && <span className="font-label text-[11px] font-bold caps-12 text-accent">{subtitle}</span>}
      <h1 className="font-display text-[36px] font-bold tracking-wide text-ink drop-shadow-sm">{title}</h1>
      <div className="h-[1px] w-32 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      {caption && <p className="max-w-lg font-serif text-[15px] italic leading-relaxed text-ink/85">{caption}</p>}
      <TitleContinueHint />
    </div>
  )
}

registerStageLayout(
  { kind: 'title_card', id: 'classic', label: 'Classic', description: 'Centred title with a fine accent rule', order: 0 },
  ClassicTitle
)
