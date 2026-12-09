import { registerStageLayout } from '../layouts'
import { TitleContinueHint, type TitleCardProps } from './titleCardParts'

/** No ornaments at all: small lower-left type straight on the art, film-credit style. */
function MinimalTitle({ title, subtitle, caption }: TitleCardProps) {
  return (
    <div className="absolute bottom-[12%] left-[7%] z-10 flex max-w-xl flex-col items-start gap-1.5 text-left">
      {subtitle && <span className="font-ui text-[11px] tracking-[0.3em] text-ink/70">{subtitle}</span>}
      <h1 className="font-ui text-[26px] font-light tracking-[0.12em] text-ink">{title}</h1>
      {caption && <p className="pt-1 font-ui text-[13px] leading-relaxed text-ink/70">{caption}</p>}
      <TitleContinueHint className="pt-3 font-ui text-[10px] tracking-widest text-dim/70" />
    </div>
  )
}

registerStageLayout(
  { kind: 'title_card', id: 'minimal', label: 'Minimal', description: 'Boxless film-credit type in the lower left', order: 2 },
  MinimalTitle
)
