import { registerStageLayout } from '../layouts'
import { SplashFields, SplashFooter, SplashStandee, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

function MangaSplash(p: CharacterSplashProps) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1] opacity-30"
        style={{
          backgroundImage:
            'repeating-conic-gradient(from 0deg at 36% 50%, color-mix(in srgb, var(--color-accent) 26%, transparent) 0deg 2deg, transparent 2deg 9deg)'
        }}
      />
      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 md:grid-cols-[minmax(260px,42%)_1fr]">
        <SplashStandee portrait={p.portrait} name={p.displayName} className="h-[340px] md:h-[460px]" />
        <div className="flex flex-col gap-3 border-l-4 border-l-accent pl-5">
          {p.epithet && <span className="self-start font-label text-[11px] font-bold caps-14 text-accent">{p.epithet}</span>}
          <h1 className="font-display text-[40px] font-bold leading-none tracking-tight text-ink sm:text-[50px]">{p.displayName}</h1>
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
    id: 'manga',
    label: 'Manga Impact',
    description: 'Radial speedlines and a kinetic bar',
    order: 2,
    matches: (d) => d.splashStyle === 'manga'
  },
  MangaSplash
)
