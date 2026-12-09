import { registerStageLayout } from '../layouts'
import { SplashFields, SplashFooter, SplashStandee, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

function HadesSplash(p: CharacterSplashProps) {
  return (
    <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 items-center gap-6 md:grid-cols-[minmax(260px,42%)_1fr]">
      <SplashStandee portrait={p.portrait} name={p.displayName} className="h-[340px] md:h-[460px]" />
      <div className="flex flex-col gap-3">
        {p.epithet && <span className="self-start font-label text-[11px] font-bold caps-14 text-accent">{p.epithet}</span>}
        <h1 className="font-display text-[36px] font-bold leading-none tracking-tight text-ink sm:text-[46px]">{p.displayName}</h1>
        <div className="h-[2px] w-28 bg-gradient-to-r from-accent to-transparent" />
        <SplashTraits traits={p.traits} />
        <SplashTagline text={p.tagline} className="shell-slate mt-1 border-l-2 border-l-accent px-5 py-3.5 shadow-xl" />
        <SplashFields fields={p.fields} />
        <SplashFooter onExit={p.onExit} />
      </div>
    </div>
  )
}

registerStageLayout(
  {
    kind: 'character_card',
    id: 'hades',
    label: 'Hades Plaque',
    description: 'Sculpted card beside an unboxed standee',
    order: 0,
    matches: (d) => d.splashStyle === 'hades'
  },
  HadesSplash
)
