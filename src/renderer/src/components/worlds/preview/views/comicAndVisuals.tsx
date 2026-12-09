import { Gem, MapPin } from 'lucide-react'
import { dynamicActorDef, isDynamicActorRef, type ComicLayoutKind } from '@shared/game/storyboards'
import { cn } from '../../../../lib/cn'
import { findPage, useData, usePage } from '../../../../store/data'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { StageBackdrop } from '../../../play/stageVisuals'
import { activeStageLayoutId } from '../../../play/storyboard/layouts'
import '../../../play/storyboard/layouts/all'
import { registerNodePreview } from '../registry'
import type { NodePreviewProps } from '../shared'

const MINI_GRID = new Map<ComicLayoutKind, string>([
  ['split_2', 'grid-cols-2 grid-rows-1'],
  ['strip_3', 'grid-cols-3 grid-rows-1'],
  ['manga_4', 'grid-cols-2 grid-rows-2'],
  ['splash_3', 'grid-cols-2 grid-rows-2'],
  ['tall_2', 'grid-cols-1 grid-rows-2']
])

function CharacterCardPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  const pages = useData((s) => s.pages)
  const rawSheet = d.speakerSheet?.trim() || ''
  const dyn = dynamicActorDef(rawSheet)
  const staticSheet = dyn ? '' : rawSheet
  const meta = staticSheet ? findPage(pages, staticSheet) : undefined
  const page = usePage(meta?.id ?? (staticSheet || null))
  const sheetImg =
    (page as { portrait?: string; image?: string } | null)?.portrait ??
    (page as { image?: string } | null)?.image ??
    undefined
  const portrait = d.speakerImage || (isDynamicActorRef(rawSheet) ? undefined : sheetImg)
  const name = d.speakerName?.trim() || dyn?.shortLabel || page?.title || meta?.title || node.title || 'Character'
  const style = activeStageLayoutId('character_card', d)

  return (
    <div className="group/vis relative flex h-full w-full items-center justify-between overflow-hidden bg-bg px-2.5 py-2">
      <StageBackdrop backdropImage={d.image} ambientImage={portrait} darken="medium" camera={d.camera} />
      {artButton}
      {style === 'borderlands' && (
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 top-1/2 z-[1] h-10 -translate-y-1/2 -rotate-3 border-y border-accent/60 bg-bg/80"
        />
      )}
      {portrait && (
        <div className={cn('relative z-[2] shrink-0 overflow-hidden', isInspector ? 'h-24 w-20' : 'h-16 w-12')}>
          <AssetMedia
            id={portrait}
            className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,currentColor_72%,transparent_100%)]"
          />
        </div>
      )}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col gap-0.5 pl-2">
        {d.epithet && (
          <span className="truncate font-label text-[8px] font-bold caps-10 text-accent">{d.epithet}</span>
        )}
        <span className={cn('truncate font-display font-bold text-ink', isInspector ? 'text-[16px]' : 'text-[12px]')}>
          {name}
        </span>
        {d.caption && (
          <p className="line-clamp-2 font-serif text-[9.5px] leading-snug text-dim">{d.caption}</p>
        )}
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'character_card', supportsArt: true, Component: CharacterCardPreview })

function ComicPanelPreview({ node, artButton }: NodePreviewProps) {
  const d = node.data
  const layout: ComicLayoutKind = d.comicLayout ?? 'strip_3'
  const panels = d.comicPanels ?? []
  const gridClass = MINI_GRID.get(layout) ?? MINI_GRID.get('strip_3')!

  return (
    <div className="group/vis relative flex h-full w-full flex-col overflow-hidden bg-bg p-1.5">
      {artButton}
      <div className={cn('grid h-full w-full gap-1', gridClass)}>
        {(panels.length ? panels : [{ id: 'p1' }]).slice(0, 4).map((p, i) => (
          <div
            key={p.id}
            className={cn(
              'relative overflow-hidden border border-line/65 tone-well-70',
              layout === 'splash_3' && i === 0 && 'row-span-2'
            )}
          >
            {'image' in p && p.image && <AssetMedia id={p.image} className="h-full w-full object-cover" />}
            {'sfxStamp' in p && p.sfxStamp && (
              <span className="absolute right-0.5 top-0.5 -rotate-6 bg-accent px-1 font-display text-[7px] font-black uppercase text-on-accent">
                {p.sfxStamp}
              </span>
            )}
            {'text' in p && p.text && (
              <span className="absolute inset-x-0.5 bottom-0.5 truncate tone-panel-90 px-1 text-[7.5px] text-ink">
                {p.text}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
registerNodePreview({ kind: 'comic_panel', supportsArt: false, Component: ComicPanelPreview })

function LocationBannerPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  const title = d.subtitle?.trim() || d.placeKey?.trim() || node.title || 'Location'
  return (
    <div className="group/vis relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-bg px-3 py-2 text-center">
      <StageBackdrop backdropImage={d.image} darken="medium" camera={d.camera} />
      {artButton}
      {d.stampMeta && (
        <span className="relative z-10 flex items-center gap-1 font-label text-[8px] font-bold caps-12 text-accent">
          <MapPin className="h-2.5 w-2.5" />
          {d.stampMeta}
        </span>
      )}
      <div className="relative z-10 my-0.5 h-px w-2/3 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      <span
        className={cn(
          'relative z-10 line-clamp-1 font-display font-bold uppercase tracking-widest text-ink',
          isInspector ? 'text-[16px]' : 'text-[11.5px]'
        )}
      >
        {title}
      </span>
      <div className="relative z-10 my-0.5 h-px w-2/3 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      {d.caption && <p className="relative z-10 line-clamp-1 font-serif text-[9.5px] italic text-dim">{d.caption}</p>}
    </div>
  )
}
registerNodePreview({ kind: 'location_banner', supportsArt: true, Component: LocationBannerPreview })

function ItemSpotlightPreview({ node, isInspector, artButton }: NodePreviewProps) {
  const d = node.data
  return (
    <div className="group/vis relative flex h-full w-full flex-col items-center justify-center gap-1 overflow-hidden bg-bg px-3 py-2 text-center">
      {artButton}
      <span className="font-label text-[8px] font-bold caps-12 text-accent">{d.subtitle || 'Relic'}</span>
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden border border-accent/65 tone-well-70 shadow-lg',
          isInspector ? 'h-16 w-16' : 'h-11 w-11'
        )}
      >
        {d.image ? (
          <AssetMedia id={d.image} className="h-full w-full object-cover" />
        ) : (
          <Gem className="h-5 w-5 text-accent/75" />
        )}
      </div>
      <span className="line-clamp-1 font-display text-[11px] font-bold text-ink">
        {d.itemId || node.title || 'Relic Reveal'}
      </span>
    </div>
  )
}
registerNodePreview({ kind: 'item_spotlight', supportsArt: true, Component: ItemSpotlightPreview })
