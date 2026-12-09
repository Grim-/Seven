import { registerStageLayout } from '../layouts'
import { TitleContinueHint, type TitleCardProps } from './titleCardParts'

/** A sculpted physical plate holding the title, like a location or act card. */
function PlateTitle({ title, subtitle, caption }: TitleCardProps) {
  return (
    <div className="relative z-10 flex flex-col items-center gap-4">
      <div className="shell-slate flex min-w-[320px] max-w-2xl flex-col items-center gap-2 border-y-2 border-accent/70 px-10 py-6 shadow-2xl">
        {subtitle && <span className="font-label text-[10.5px] font-bold caps-14 text-accent">{subtitle}</span>}
        <h1 className="font-display text-[34px] font-bold tracking-wide text-ink">{title}</h1>
        {caption && <p className="max-w-md pt-1 font-serif text-[14.5px] italic leading-relaxed text-ink/85">{caption}</p>}
      </div>
      <TitleContinueHint className="font-ui text-[11px] font-semibold tracking-widest text-dim/85" />
    </div>
  )
}

registerStageLayout(
  { kind: 'title_card', id: 'plate', label: 'Plate', description: 'Title held on a sculpted physical plate', order: 4 },
  PlateTitle
)
