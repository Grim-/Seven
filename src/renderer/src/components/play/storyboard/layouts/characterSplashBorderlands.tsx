import { registerStageLayout } from '../layouts'
import { SplashFields, SplashFooter, SplashStandee, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

function BorderlandsSplash(p: CharacterSplashProps) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-12 top-1/2 z-[1] h-52 -translate-y-1/2 -rotate-3 border-y-2 border-accent/70 bg-gradient-to-r from-bg/95 via-panel/90 to-accent/18 shadow-2xl"
      />
      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 md:grid-cols-[minmax(260px,42%)_1fr]">
        <SplashStandee portrait={p.portrait} name={p.displayName} className="h-[340px] md:h-[460px]" />
        <div className="flex -rotate-1 flex-col gap-3">
          {p.epithet && (
            <span className="self-start bg-accent px-3 py-1 font-label text-[11px] font-bold caps-14 text-on-accent shadow-lg">{p.epithet}</span>
          )}
          <h1 className="font-display text-[42px] font-bold uppercase leading-none tracking-tight text-ink sm:text-[54px]">{p.displayName}</h1>
          <div className="h-[2px] w-28 bg-gradient-to-r from-accent to-transparent" />
          <SplashTraits traits={p.traits} />
          <SplashTagline text={p.tagline} className="mt-1" />
          <SplashFields fields={p.fields} />
          <SplashFooter onExit={p.onExit} />
        </div>
      </div>
    </>
  )
}

registerStageLayout(
  {
    kind: 'character_card',
    id: 'borderlands',
    label: 'Slash Freeze',
    description: 'Angled graphic slash and a bold title',
    order: 1,
    matches: (d) => d.splashStyle === 'borderlands'
  },
  BorderlandsSplash
)
