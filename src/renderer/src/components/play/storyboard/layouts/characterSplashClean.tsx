import { registerStageLayout } from '../layouts'
import { SplashFooter, SplashStandee, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

/** No boxes at all: the art fills the right, the name sits straight on the stage with only a soft fade behind it. */
function CleanSplash(p: CharacterSplashProps) {
  return (
    <>
      <SplashStandee portrait={p.portrait} name={p.displayName} className="absolute inset-y-0 right-[4%] z-[2] w-[46%]" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-[3] w-2/3 bg-gradient-to-r from-bg/85 via-bg/45 to-transparent" />
      <div className="relative z-10 mr-auto flex max-w-xl flex-col gap-2.5 self-end pb-6 pl-[4%]">
        {p.epithet && <span className="font-serif text-[15px] italic text-accent">{p.epithet}</span>}
        <h1 className="font-display text-[48px] font-bold leading-[0.95] tracking-tight text-ink drop-shadow-lg sm:text-[64px]">{p.displayName}</h1>
        <SplashTraits traits={p.traits} plain />
        <SplashTagline text={p.tagline} className="pt-1" />
        <SplashFooter onExit={p.onExit} />
      </div>
    </>
  )
}

registerStageLayout(
  { kind: 'character_card', id: 'clean', label: 'Clean', description: 'Boxless: big name on the stage, art bleeding in', order: 3 },
  CleanSplash
)
