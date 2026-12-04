import { Film, ScrollText } from 'lucide-react'
import { resolveNarrationBeats, resolveSceneLines } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { findPage, useData, usePage } from '../../../../store/data'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { StageBackdrop } from '../../../play/stageVisuals'
import { registerNodePreview } from '../registry'
import { PreviewMoodWash, type NodePreviewProps } from '../shared'

const CURTAIN_MODES = new Map<string, { label: string; washClass: string }>([
  ['fade_in', { label: 'FADE IN', washClass: 'bg-gradient-to-b from-accent/18 via-transparent to-transparent' }],
  ['hold', { label: 'HOLD', washClass: 'bg-canvas/75' }],
  ['fade_black', { label: 'FADE TO BLACK', washClass: 'bg-canvas/75' }]
])

function CurtainPreview({ node, isInspector }: NodePreviewProps) {
  const d = node.data
  const mode = CURTAIN_MODES.get(d.curtainMode ?? 'fade_black') ?? CURTAIN_MODES.get('fade_black')!
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-bg px-3 py-2 text-center">
      <div className={cn('pointer-events-none absolute inset-0', mode.washClass)} />
      <span className="relative z-10 mb-1 flex items-center gap-1 font-label text-[8.5px] font-bold caps-10 text-faint">
        <Film className="h-2.5 w-2.5 text-accent" />
        {mode.label}
      </span>
      <p className={cn('relative z-10 line-clamp-2 font-serif italic text-ink/90', isInspector ? 'text-[13px]' : 'text-[11px]')}>
        {d.caption?.trim() || 'A quiet beat in the dark…'}
      </p>
    </div>
  )
}
registerNodePreview({ kind: 'curtain', Component: CurtainPreview })

function TitleCardPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  return (
    <div className="group/vis relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-bg px-3 py-2 text-center">
      <StageBackdrop backdropImage={d.image} darken="medium" />
      <PreviewMoodWash preset={d.moodPreset} strength={d.moodStrength} />
      {artButton}
      {d.subtitle && (
        <span className="relative z-10 font-label text-[8.5px] font-bold caps-14 text-accent">
          {d.subtitle}
        </span>
      )}
      <div className={cn('relative z-10 line-clamp-2 font-display font-bold tracking-wide text-ink', isInspector ? 'text-[16px]' : 'text-[13px]')}>
        {node.title || 'Chapter Title'}
      </div>
      {d.caption && (
        <p className="relative z-10 mt-0.5 line-clamp-1 font-serif text-[10.5px] italic text-dim">
          {d.caption}
        </p>
      )}
    </div>
  )
}
registerNodePreview({ kind: 'title_card', supportsArt: true, Component: TitleCardPreview })

function NarrationPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  const beats = resolveNarrationBeats(d)
  const first = beats[0]?.text.trim()
  return (
    <div className="group/vis relative flex h-full w-full flex-col justify-end overflow-hidden bg-bg p-2">
      <StageBackdrop backdropImage={d.image} darken={d.image ? 'medium' : 'deep'} />
      <PreviewMoodWash preset={d.moodPreset} strength={d.moodStrength} />
      {artButton}
      {beats.length > 1 && (
        <span className="absolute left-1.5 top-1.5 z-10 border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-data text-[9px] font-bold text-accent">
          {beats.length} beats
        </span>
      )}
      <div className="relative z-10 border-l-2 border-l-accent/70 tone-panel-85 px-2 py-1.5 backdrop-blur-xs">
        <p className={cn('line-clamp-3 font-serif leading-snug text-ink', isInspector ? 'text-[12px]' : 'text-[10.5px]')}>
          {first || 'Narration prose appears here…'}
        </p>
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'narration', supportsArt: true, Component: NarrationPreview })

const STANDEE_SIDE_POS = new Map<string, string>([
  ['right', 'right-2'],
  ['center', 'left-1/2 -translate-x-1/2'],
  ['left', 'left-2']
])

function SceneLinePreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  const pages = useData((s) => s.pages)
  const lines = resolveSceneLines(d)
  const first = lines[0]

  const sheetRef = first?.speakerSheet?.trim() || d.speakerSheet?.trim() || ''
  const sheetMeta = sheetRef ? findPage(pages, sheetRef) : undefined
  const sheetPage = usePage(sheetMeta?.id ?? (sheetRef || null))
  const sheetPortrait =
    (sheetPage as { portrait?: string; image?: string } | null)?.portrait ??
    (sheetPage as { image?: string } | null)?.image ??
    undefined

  const speaker = first?.speakerName?.trim() || sheetPage?.title || sheetMeta?.title || 'Speaker'
  const portrait = first?.speakerImage || sheetPortrait || lines.find((l) => l.speakerImage)?.speakerImage || d.speakerImage
  const side = first?.standeeSide ?? d.standeeSide ?? 'left'
  const sidePos = STANDEE_SIDE_POS.get(side) ?? STANDEE_SIDE_POS.get('left')!

  return (
    <div className="group/vis relative flex h-full w-full flex-col justify-end overflow-hidden bg-bg p-2">
      <StageBackdrop backdropImage={d.image} ambientImage={portrait} darken="medium" />
      <PreviewMoodWash preset={d.moodPreset} strength={d.moodStrength} />
      {artButton}

      {portrait && (
        <div
          className={cn(
            'pointer-events-none absolute bottom-0 z-[5] overflow-hidden',
            isInspector ? 'h-[88%] w-24' : 'h-[85%] w-16',
            sidePos
          )}
        >
          <AssetMedia
            id={portrait}
            className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,currentColor_65%,transparent_100%)]"
          />
        </div>
      )}

      {lines.length > 1 && (
        <span className="absolute left-1.5 top-1.5 z-10 border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-data text-[9px] font-bold text-accent">
          {lines.length} lines
        </span>
      )}

      <div className="relative z-10 border-l-2 border-l-accent tone-panel-90 px-2 py-1 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-1">
          <span className="truncate font-display text-[10px] font-bold text-accent">{speaker}</span>
          <span className="shrink-0 font-label text-[8px] uppercase text-faint">{side}</span>
        </div>
        <p className={cn('line-clamp-2 font-serif leading-snug text-ink', isInspector ? 'text-[11.5px]' : 'text-[10px]')}>
          {first?.text?.trim() || 'Spoken dialogue line…'}
        </p>
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'scene_line', supportsArt: true, Component: SceneLinePreview })

function StoryScrollPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  const choices = d.choices ?? []
  const maxVisible = isInspector ? 4 : 2

  return (
    <div className="group/vis relative flex h-full w-full flex-col justify-between overflow-hidden bg-bg p-2">
      <StageBackdrop backdropImage={d.image} darken={d.image ? 'medium' : 'deep'} />
      <PreviewMoodWash preset={d.moodPreset} strength={d.moodStrength} />
      {artButton}

      <div className="relative z-10 flex min-h-0 flex-col gap-0.5 pr-6">
        <div className="flex items-center gap-1 font-label text-[8.5px] font-bold caps-10 text-accent">
          <ScrollText className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">{d.subtitle?.trim() || 'STORY SCROLL'}</span>
        </div>
        <p className={cn('line-clamp-2 font-serif leading-snug text-ink', isInspector ? 'text-[12px]' : 'text-[10.5px]')}>
          {d.text?.trim() || 'Illustrated scene prose with interactive choices…'}
        </p>
      </div>

      <div className="relative z-10 mt-1 flex flex-wrap gap-1">
        {choices.length === 0 ? (
          <span className="border border-dashed border-line/60 tone-panel-80 px-1.5 py-0.5 text-[9px] text-faint">
            No choices yet
          </span>
        ) : (
          <>
            {choices.slice(0, maxVisible).map((ch) => (
              <span
                key={ch.id}
                className="flex max-w-[118px] items-center gap-1 border border-accent/45 tone-panel-90 px-1.5 py-0.5 text-[9px] font-semibold text-ink"
              >
                <span className="truncate">{ch.label || 'Choice'}</span>
                {ch.checkId && <span className="shrink-0 font-data text-[8px] text-alert">DC{ch.dc ?? 12}</span>}
              </span>
            ))}
            {choices.length > maxVisible && (
              <span className="border border-line/50 tone-panel-85 px-1.5 py-0.5 font-data text-[9px] text-dim">
                +{choices.length - maxVisible}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'story_scroll', supportsArt: true, Component: StoryScrollPreview })
