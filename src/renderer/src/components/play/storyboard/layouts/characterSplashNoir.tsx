import { registerStageLayout } from '../layouts'
import { SplashFooter, SplashStandee, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

/** Desaturated portrait between letterbox bars, a thin accent rule and a quiet serif name. */
function NoirSplash(p: CharacterSplashProps) {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-[12%] bg-bg" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[4] h-[12%] bg-bg" />
      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-8 md:grid-cols-[1fr_minmax(240px,38%)]">
        <div className="flex flex-col gap-3 md:order-1">
          <div className="h-px w-40 bg-accent" />
          <h1 className="font-serif text-[40px] italic leading-tight text-ink sm:text-[52px]">{p.displayName}</h1>
          {p.epithet && <span className="font-label text-[10.5px] font-bold caps-14 text-dim">{p.epithet}</span>}
          <SplashTraits traits={p.traits} plain />
          <SplashTagline text={p.tagline} className="border-l border-line/60 pl-4" />
          <SplashFooter onExit={p.onExit} />
        </div>
        <SplashStandee
          portrait={p.portrait}
          name={p.displayName}
          className="h-[320px] grayscale contrast-125 md:order-2 md:h-[440px]"
        />
      </div>
    </>
  )
}

registerStageLayout(
  { kind: 'character_card', id: 'noir', label: 'Noir', description: 'Monochrome art, letterbox bars, quiet serif name', order: 4 },
  NoirSplash
)
