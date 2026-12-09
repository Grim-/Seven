import { AssetMedia } from '../../../pictures/AssetMedia'
import { registerStageLayout } from '../layouts'
import { SplashFooter, SplashTagline, SplashTraits, type CharacterSplashProps } from './characterSplashParts'

/** A tall physical calling card held centre stage: framed art, engraved name plate, traits as the card's suit. */
function TarotSplash(p: CharacterSplashProps) {
  return (
    <div className="relative z-10 flex flex-col items-center gap-4">
      <div className="shell-slate flex w-[260px] flex-col border-2 border-accent/70 p-2 shadow-2xl sm:w-[300px]">
        {p.epithet && <span className="pb-1.5 text-center font-label text-[10px] font-bold caps-14 text-accent">{p.epithet}</span>}
        <div className="relative aspect-[3/4] overflow-hidden border border-accent/45 bg-bg">
          {p.portrait ? (
            <AssetMedia id={p.portrait} className="h-full w-full object-cover object-top" />
          ) : (
            <span className="flex h-full items-center justify-center font-display text-[64px] font-bold text-accent/45">
              {p.displayName.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <span className="pt-2 text-center font-display text-[22px] font-bold leading-tight text-ink">{p.displayName}</span>
        <div className="flex justify-center pb-1 pt-1">
          <SplashTraits traits={p.traits} plain />
        </div>
      </div>
      <SplashTagline text={p.tagline} className="text-center" />
      <SplashFooter onExit={p.onExit} className="w-[300px]" />
    </div>
  )
}

registerStageLayout(
  { kind: 'character_card', id: 'tarot', label: 'Calling Card', description: 'Tall framed card centre stage, tarot style', order: 5 },
  TarotSplash
)
