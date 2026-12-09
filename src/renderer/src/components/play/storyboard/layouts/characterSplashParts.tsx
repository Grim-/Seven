import { ChevronRight } from 'lucide-react'
import { cn } from '../../../../lib/cn'
import { Markdown } from '../../../chat/Markdown'
import { CharacterStandee } from '../../stageVisuals'

/** What every Character Splash layout gets from the `character_card` stage. */
export interface CharacterSplashProps {
  portrait: string | null
  displayName: string
  epithet: string
  tagline: string
  traits: readonly string[]
  /** Live Character Sheet fields worth showing. */
  fields: readonly { key: string; value: string }[]
  onExit: () => void
}

/** Unboxed, edge-feathered portrait (or initials when there is no art). */
export function SplashStandee({ portrait, name, className }: { portrait: string | null; name: string; className?: string }) {
  return (
    <div className={cn('relative flex items-end justify-center', className)}>
      {portrait ? (
        <div className="h-full w-full max-w-[380px]">
          <CharacterStandee image={portrait} name={name} align="center" />
        </div>
      ) : (
        <div className="shell-slate flex h-64 w-52 items-center justify-center border border-accent/45">
          <span className="font-display text-[64px] font-bold text-accent/45">{name.slice(0, 2).toUpperCase()}</span>
        </div>
      )}
    </div>
  )
}

export function SplashTraits({ traits, plain = false }: { traits: readonly string[]; plain?: boolean }) {
  if (!traits.length) return null
  if (plain) return <span className="font-label text-[11px] font-bold caps-10 text-accent">{traits.join('  ·  ')}</span>
  return (
    <div className="flex flex-wrap gap-1.5 pt-0.5">
      {traits.map((trait, ti) => (
        <span key={`${trait}-${ti}`} className="shell-slate border border-accent/45 px-2.5 py-0.5 font-label text-[10px] font-bold caps-8 text-accent">
          {trait}
        </span>
      ))}
    </div>
  )
}

export function SplashTagline({ text, className }: { text: string; className?: string }) {
  if (!text) return null
  return (
    <div className={cn('max-w-xl', className)}>
      <Markdown text={text} className="font-serif text-[16px] leading-relaxed text-ink/95" />
    </div>
  )
}

export function SplashFields({ fields }: { fields: CharacterSplashProps['fields'] }) {
  if (!fields.length) return null
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="shell-slate mt-1 grid max-h-48 max-w-xl grid-cols-1 gap-2 overflow-y-auto border border-line/50 p-3 sm:grid-cols-2"
    >
      {fields.map((f) => (
        <div key={f.key} className="flex flex-col gap-0.5 border-l-2 border-l-accent/55 pl-2">
          <span className="font-label text-[9px] font-bold caps-10 text-accent">{f.key}</span>
          <span className="line-clamp-3 font-ui text-[11.5px] leading-snug text-ink/90">{f.value}</span>
        </div>
      ))}
    </div>
  )
}

export function SplashFooter({ onExit, className }: { onExit: () => void; className?: string }) {
  return (
    <div className={cn('mt-2 flex items-center justify-between gap-4 pt-2', className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onExit()
        }}
        className="font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
      >
        Exit
      </button>
      <span className="inline-flex items-center gap-1 font-display text-[12.5px] font-bold text-accent">
        <span>Continue</span>
        <ChevronRight className="h-4 w-4 animate-pulse" />
      </span>
    </div>
  )
}
