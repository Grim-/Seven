import { registerStageLayout } from '../layouts'
import { TitleContinueHint, type TitleCardProps } from './titleCardParts'

/** Huge tilted title that punches in, on an angled accent band. */
function SlamTitle({ title, subtitle, caption }: TitleCardProps) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-16 top-1/2 z-[1] h-40 -translate-y-1/2 -rotate-3 border-y-4 border-accent bg-bg/85"
      />
      <div className="relative z-10 flex -rotate-3 flex-col items-center gap-2" style={{ animation: 'reveal-slam 320ms cubic-bezier(0.2, 1.4, 0.4, 1) both' }}>
        {subtitle && <span className="bg-accent px-3 py-0.5 font-label text-[12px] font-bold caps-14 text-on-accent">{subtitle}</span>}
        <h1 className="font-display text-[56px] font-black uppercase leading-none tracking-tight text-ink sm:text-[72px]">{title}</h1>
      </div>
      {caption && <p className="relative z-10 mt-16 max-w-lg font-serif text-[15px] italic text-ink/85">{caption}</p>}
      <TitleContinueHint className="relative z-10 pt-4 font-ui text-[11px] font-semibold tracking-widest text-dim/85" />
    </>
  )
}

registerStageLayout(
  { kind: 'title_card', id: 'slam', label: 'Slam', description: 'Huge tilted title punching in on an accent band', order: 3 },
  SlamTitle
)
