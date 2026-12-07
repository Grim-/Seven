import { useMemo, type ComponentType } from 'react'
import { CloudRain, HelpCircle, MessageCircle, Music, Sparkles, UserCheck, Wand2 } from 'lucide-react'
import { resolveLegacyAudioPatch } from '@shared/audio'
import type { StoryNodeData } from '@shared/game/storyboards'
import { showName } from '@shared/ids'
import { resolveActiveEffects, visualEffectDef } from '@shared/visualEffects'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../lib/cn'
import { useData } from '../../../../store/data'
import { useKindEntries } from '../../../../views/data/useKindEntries'
import { VisualEffectsLayer } from '../../../backdrop/VisualEffectsLayer'
import { SheetPortrait } from '../../../data/SheetPortrait'
import { useEntryPreview } from '../../../entries/entryPreview'
import { StageBackdrop } from '../../../play/stageVisuals'
import { registerNodePreview } from '../registry'
import type { NodePreviewProps } from '../shared'

function ChoicesInputBody({ d }: { d: StoryNodeData }) {
  const opts = d.choiceOptions ?? []
  if (!opts.length) return <span className="text-[9px] text-faint">Choice pills…</span>
  return (
    <>
      {opts.slice(0, 3).map((opt, i) => (
        <span key={i} className="truncate max-w-[96px] border border-accent/45 bg-accent/12 px-1.5 py-0.5 text-[9px] font-semibold text-ink">
          {opt}
        </span>
      ))}
    </>
  )
}

function SliderInputBody({ d }: { d: StoryNodeData }) {
  return (
    <div className="flex w-full items-center gap-1.5 font-data text-[9.5px] text-dim">
      <span>{d.min ?? 1}</span>
      <div className="h-1 flex-1 bg-line/50">
        <div className="h-full w-1/2 bg-accent" />
      </div>
      <span>{d.max ?? 10}</span>
    </div>
  )
}

function TextInputBody() {
  return (
    <div className="h-5 w-full border border-line/55 tone-panel-80 px-1.5 text-[9.5px] leading-5 text-faint">
      Player types answer…
    </div>
  )
}

const INPUT_BODY_BY_MODE = new Map<string, ComponentType<{ d: StoryNodeData }>>([
  ['choices', ChoicesInputBody],
  ['slider', SliderInputBody],
  ['text', TextInputBody]
])

function PlayerInputPreview({ node, isInspector }: NodePreviewProps) {
  const d = node.data
  const Body = INPUT_BODY_BY_MODE.get(d.inputMode ?? 'choices') ?? ChoicesInputBody
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden tone-well-80 p-2">
      <div className="flex items-start justify-between gap-1.5">
        <span className="flex items-center gap-1 font-label text-[8.5px] font-bold caps-8 text-accent">
          <HelpCircle className="h-2.5 w-2.5" />
          PROMPT
        </span>
        <span className="shrink-0 font-data text-[9px] text-tint-cyan">{`{{${d.varName || 'answer'}}}`}</span>
      </div>
      <p className={cn('line-clamp-2 leading-snug text-ink', isInspector ? 'text-[12px]' : 'text-[10.5px]')}>
        {d.text?.trim() || 'Ask the player a question…'}
      </p>
      <div className="flex flex-wrap items-center gap-1 pt-0.5">
        <Body d={d} />
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'player_input', Component: PlayerInputPreview })

function CardDrawPreview({ node }: NodePreviewProps) {
  const d = node.data
  const qty = Math.max(1, Math.min(5, d.drawCount ?? 1))
  const fanCount = Math.min(3, qty)
  return (
    <div className="relative flex h-full w-full items-center gap-2.5 overflow-hidden tone-well-80 px-2.5 py-2">
      <div className="relative flex h-14 w-16 shrink-0 items-center justify-center">
        {Array.from({ length: fanCount }).map((_, i) => {
          const offset = i - (fanCount - 1) / 2
          return (
            <div
              key={i}
              style={{ transform: `translateX(${offset * 8}px) rotate(${offset * 7}deg)` }}
              className="shell-slate absolute flex h-12 w-9 items-center justify-center border border-accent/60 shadow-md"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
            </div>
          )
        })}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-data text-[10px] font-bold text-accent">
          Draw {qty}× · {d.deckKind === 'deck' ? 'Deck' : 'Repo'}
        </span>
        <span className="truncate font-display text-[11.5px] font-bold text-ink">
          {d.sourceId || 'Unset Source'}
        </span>
        <span className="truncate font-data text-[9.5px] text-tint-cyan">
          → {`{{${d.varName || 'drawn_card'}}}`}
        </span>
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'card_draw', Component: CardDrawPreview })

function AtmospherePreview({ node }: NodePreviewProps) {
  const d = node.data
  const active = resolveActiveEffects({
    weather: d.weather,
    moodPreset: d.moodPreset,
    moodStrength: d.moodStrength,
    effects: d.effects
  })
  const audioPatch = resolveLegacyAudioPatch(d.audio, d.ambientTrack)
  const audioLabel = [
    audioPatch?.music?.action === 'play' ? 'Music' : audioPatch?.music?.action === 'stop' ? 'Silence Music' : '',
    audioPatch?.ambience?.action === 'play' ? 'Ambience' : '',
    audioPatch?.sfx?.length ? `${audioPatch.sfx.length} SFX` : ''
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-bg p-2">
      <VisualEffectsLayer
        effects={d.effects}
        weather={d.weather}
        moodPreset={d.moodPreset}
        moodStrength={d.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[5]"
        impactZ={null}
        listenBus={false}
      />
      <div className="relative z-10 flex flex-wrap items-center gap-1">
        {active.length > 0 ? (
          active.slice(0, 3).map((inst) => (
            <span
              key={inst.id}
              className="border border-line/50 tone-panel-85 px-1.5 py-0.5 font-label text-[8.5px] caps-6 text-ink"
            >
              {visualEffectDef(inst.id)?.label ?? inst.id}
            </span>
          ))
        ) : (
          <span className="flex items-center gap-1 font-label text-[9px] font-bold caps-8 text-tint-cyan">
            <CloudRain className="h-3 w-3" />
            Clear
          </span>
        )}
        {active.length > 3 && (
          <span className="font-data text-[8.5px] text-dim">+{active.length - 3}</span>
        )}
      </div>
      <div className="relative z-10 flex items-center gap-1 text-[10px] text-dim">
        <Music className="h-3 w-3 shrink-0 text-accent" />
        <span className="truncate">{audioLabel || 'Audio unchanged'}</span>
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'atmosphere', Component: AtmospherePreview })

function DialoguePreview({ node }: NodePreviewProps) {
  const d = node.data
  return (
    <div className="relative flex h-full w-full flex-col justify-end overflow-hidden tone-well-80 p-2">
      <div className="border-l-2 border-l-accent tone-panel-90 px-2 py-1.5">
        <div className="flex items-center gap-1 font-display text-[10px] font-bold text-accent">
          <MessageCircle className="h-3 w-3 shrink-0" />
          <span className="truncate">{d.speakerRef || 'Pick Speaker NPC'}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 font-serif text-[10.5px] leading-snug text-ink">
          {d.openingLine?.trim() || 'Opens live Play View dialogue…'}
        </p>
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'dialogue', Component: DialoguePreview })

function HeroMiniCard({ id, title, fallbackImage }: { id: string; title: string; fallbackImage?: string | null }) {
  const preview = useEntryPreview(actorLink(id))
  const img = (preview && !('missing' in preview) ? preview.image : null) ?? fallbackImage ?? null
  const label = showName(title)
  return (
    <div className="relative h-full w-14 shrink-0 overflow-hidden border border-accent/55 bg-bg shadow-md">
      {img ? (
        <SheetPortrait image={img} className="h-full w-full object-cover object-top" />
      ) : (
        <div className="flex h-full w-full items-center justify-center tone-panel-80 font-display text-[13px] font-bold text-dim">
          {label.slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/85 to-transparent px-1 pb-0.5 pt-3">
        <span className="block truncate font-display text-[8px] font-bold text-ink">{label}</span>
      </div>
    </div>
  )
}

function CharacterSetupPreview({ node, isInspector }: NodePreviewProps) {
  const d = node.data
  const kindSheets = useKindEntries('sheet') ?? []
  const pages = useData((s) => s.pages)
  const allowPresets = d.allowPresets !== false
  const allowSynth = d.allowAgentSynthesis !== false

  const heroes = useMemo(() => {
    const byId = new Map<string, { id: string; title: string; image?: string | null }>()
    for (const h of kindSheets) byId.set(h.id, { id: h.id, title: h.title })
    for (const p of pages) {
      if (p.type === 'sheet' && !byId.has(p.id)) byId.set(p.id, { id: p.id, title: p.title, image: p.image })
    }
    const all = [...byId.values()]
    const curated = d.presetSheets?.filter(Boolean) ?? []
    if (!curated.length) return all
    const ordered = curated.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
    return ordered.length ? ordered : all
  }, [kindSheets, pages, d.presetSheets])

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-bg p-2">
      <StageBackdrop backdropImage={d.image} darken="deep" camera={d.camera} cameraMove={d.cameraMove} />
      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 font-label text-[8.5px] font-bold caps-8 text-accent">
          <UserCheck className="h-2.5 w-2.5" />
          HERO SELECT
        </span>
        <span className="font-data text-[8.5px] text-dim">
          {allowPresets ? `${heroes.length} heroes` : 'Custom only'}
        </span>
      </div>
      <div className={cn('relative z-10 flex items-stretch justify-center gap-1.5 py-1', isInspector ? 'h-24' : 'h-16')}>
        {allowPresets &&
          heroes.slice(0, isInspector ? 4 : 3).map((h) => (
            <HeroMiniCard key={h.id} id={h.id} title={h.title} fallbackImage={h.image} />
          ))}
        {allowSynth && (
          <div className="flex w-14 shrink-0 flex-col items-center justify-center gap-1 border border-dashed border-tint-cyan/60 tone-panel-80 px-1 text-center">
            <Wand2 className="h-3.5 w-3.5 text-tint-cyan" />
            <span className="font-display text-[7.5px] font-bold leading-tight text-ink">Forge Own</span>
          </div>
        )}
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'character_setup', supportsArt: true, Component: CharacterSetupPreview })
