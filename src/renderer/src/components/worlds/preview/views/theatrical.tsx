import { useMemo, useRef } from 'react'
import { Film, ScrollText } from 'lucide-react'
import {
  dynamicActorDef,
  isDynamicActorRef,
  resolveSceneLines,
  resolveStageStateAtLine,
  type StageSlotActor
} from '@shared/game/storyboards'
import { resolveActiveEffects } from '@shared/visualEffects'
import { cn } from '../../../../lib/cn'
import { findPage, useData, usePage } from '../../../../store/data'
import { VisualEffectsLayer } from '../../../backdrop/VisualEffectsLayer'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { StageBackdrop } from '../../../play/stageVisuals'
import { registerNodePreview } from '../registry'
import type { NodePreviewProps } from '../shared'

const CURTAIN_MODES = new Map<string, { label: string; washClass: string }>([
  ['fade_in', { label: 'FADE IN', washClass: 'bg-gradient-to-b from-accent/18 via-transparent to-transparent' }],
  ['hold', { label: 'HOLD', washClass: 'bg-canvas/75' }],
  ['fade_black', { label: 'FADE TO BLACK', washClass: 'bg-canvas/75' }]
])

function PreviewFrameLayers({
  overlayImage,
  frameImage,
  letterbox
}: {
  overlayImage?: string
  frameImage?: string
  letterbox?: boolean
}) {
  return (
    <>
      {overlayImage && (
        <AssetMedia
          id={overlayImage}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover"
        />
      )}
      {frameImage && (
        <AssetMedia
          id={frameImage}
          className="pointer-events-none absolute inset-0 z-[4] h-full w-full object-fill"
        />
      )}
      {letterbox && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[9%] bg-bg" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[9%] bg-bg" />
        </>
      )}
    </>
  )
}

function CurtainPreview({ node, isInspector, impactReplayTick = 0 }: NodePreviewProps) {
  const d = node.data
  const ref = useRef<HTMLDivElement>(null)
  const mode = CURTAIN_MODES.get(d.curtainMode ?? 'fade_black') ?? CURTAIN_MODES.get('fade_black')!
  return (
    <div ref={ref} className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-bg px-3 py-2 text-center">
      <div className={cn('pointer-events-none absolute inset-0', mode.washClass)} />
      <PreviewFrameLayers overlayImage={d.overlayImage} frameImage={d.frameImage} letterbox={d.letterbox} />
      <span className="relative z-10 mb-1 flex items-center gap-1 font-label text-[8.5px] font-bold caps-10 text-faint">
        <Film className="h-2.5 w-2.5 text-accent" />
        {mode.label}
      </span>
      <p className={cn('relative z-10 line-clamp-2 font-serif italic text-ink/90', isInspector ? 'text-[13px]' : 'text-[11px]')}>
        {d.caption?.trim() || 'A quiet beat in the dark…'}
      </p>
      <VisualEffectsLayer
        effects={d.effects}
        weather={d.weather}
        moodPreset={d.moodPreset}
        moodStrength={d.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ={isInspector ? 'z-[65]' : null}
        targetRef={ref}
        triggerKey={impactReplayTick}
        listenBus={false}
      />
    </div>
  )
}
registerNodePreview({ kind: 'curtain', Component: CurtainPreview })

function TitleCardPreview({ node, isInspector, impactReplayTick = 0, artButton }: NodePreviewProps) {
  const d = node.data
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div ref={ref} className="group/vis relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-bg px-3 py-2 text-center">
      <StageBackdrop backdropImage={d.image} darken="medium" camera={d.camera} cameraMove={d.cameraMove} />
      <PreviewFrameLayers overlayImage={d.overlayImage} frameImage={d.frameImage} letterbox={d.letterbox} />
      {artButton}
      {d.subtitle && (
        <span className="relative z-10 font-label text-[8.5px] font-bold caps-14 text-accent">
          {d.subtitle}
        </span>
      )}
      <div className={cn('relative z-10 line-clamp-2 font-display font-bold tracking-wide text-ink', isInspector ? 'text-[18px]' : 'text-[13px]')}>
        {node.title || 'Chapter Title'}
      </div>
      {d.caption && (
        <p className="relative z-10 mt-0.5 line-clamp-2 font-serif text-[11px] italic text-dim">
          {d.caption}
        </p>
      )}
      <VisualEffectsLayer
        effects={d.effects}
        weather={d.weather}
        moodPreset={d.moodPreset}
        moodStrength={d.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ={isInspector ? 'z-[65]' : null}
        targetRef={ref}
        triggerKey={impactReplayTick}
        listenBus={false}
      />
    </div>
  )
}
registerNodePreview({ kind: 'title_card', supportsArt: true, Component: TitleCardPreview })

const STANDEE_SIDE_POS = new Map<string, string>([
  ['right', 'right-2'],
  ['center', 'left-1/2 -translate-x-1/2'],
  ['left', 'left-2']
])

function PreviewSlotStandee({ actor, isInspector }: { actor: StageSlotActor; isInspector: boolean }) {
  const pages = useData((s) => s.pages)
  const sheetRef = actor.speakerSheet?.trim() || ''
  const dynActor = dynamicActorDef(sheetRef)
  const staticSheetRef = dynActor ? '' : sheetRef
  const sheetMeta = staticSheetRef ? findPage(pages, staticSheetRef) : undefined
  const sheetPage = usePage(sheetMeta?.id ?? (staticSheetRef || null))
  const sheetPortrait =
    (sheetPage as { portrait?: string; image?: string } | null)?.portrait ??
    (sheetPage as { image?: string } | null)?.image ??
    undefined
  const portrait = actor.speakerImage || (isDynamicActorRef(sheetRef) ? undefined : sheetPortrait) || undefined
  if (!portrait) return null
  const sidePos = STANDEE_SIDE_POS.get(actor.slot) ?? STANDEE_SIDE_POS.get('left')!
  return (
    <div
      className={cn(
        'pointer-events-none absolute bottom-0 overflow-hidden transition-all duration-200',
        isInspector ? 'h-[86%] w-32' : 'h-[85%] w-16',
        sidePos,
        actor.speaking
          ? 'z-[3] scale-[1.02] brightness-100 saturate-100'
          : 'z-[2] scale-[0.94] brightness-[0.55] saturate-[0.7]'
      )}
    >
      <AssetMedia
        id={portrait}
        className="h-full w-full object-cover object-top [mask-image:linear-gradient(to_bottom,currentColor_68%,transparent_100%)]"
      />
    </div>
  )
}

function SceneLinePreview({ node, isInspector, focusIndex = 0, impactReplayTick = 0, artButton }: NodePreviewProps) {
  const d = node.data
  const ref = useRef<HTMLDivElement>(null)
  const pages = useData((s) => s.pages)
  const lines = resolveSceneLines(d)
  const idx = isInspector ? Math.min(Math.max(0, focusIndex), Math.max(0, lines.length - 1)) : 0
  const activeLine = lines[idx]
  const baseSceneEffects = useMemo(
    () =>
      resolveActiveEffects({
        weather: d.weather,
        moodPreset: d.moodPreset,
        moodStrength: d.moodStrength,
        effects: d.effects
      }),
    [d.weather, d.moodPreset, d.moodStrength, d.effects]
  )
  const stageState = useMemo(
    () =>
      resolveStageStateAtLine(lines, idx, {
        camera: d.camera,
        effects: baseSceneEffects
      }),
    [lines, idx, d.camera, baseSceneEffects]
  )
  const stageSlots = stageState.slots

  const sheetRef = activeLine?.speakerSheet?.trim() || ''
  const dynActor = dynamicActorDef(sheetRef)
  const staticSheetRef = dynActor ? '' : sheetRef
  const sheetMeta = staticSheetRef ? findPage(pages, staticSheetRef) : undefined
  const sheetPage = usePage(sheetMeta?.id ?? (staticSheetRef || null))
  const sheetPortrait =
    (sheetPage as { portrait?: string; image?: string } | null)?.portrait ??
    (sheetPage as { image?: string } | null)?.image ??
    undefined

  const speaker =
    activeLine?.speakerName?.trim() ||
    (dynActor ? `${dynActor.shortLabel} (Live)` : '') ||
    sheetPage?.title ||
    sheetMeta?.title ||
    ''
  const portrait = activeLine?.speakerImage || (isDynamicActorRef(sheetRef) ? undefined : sheetPortrait) || undefined
  const side = activeLine?.standeeSide ?? 'left'

  return (
    <div ref={ref} className="group/vis relative flex h-full w-full flex-col justify-end overflow-hidden bg-bg p-2.5">
      <StageBackdrop
        backdropImage={activeLine?.image ?? d.image}
        ambientImage={portrait}
        darken="medium"
        camera={stageState.camera}
        cameraMove={d.cameraMove}
      >
        {stageSlots.occupied.map((actor) => (
          <PreviewSlotStandee key={`${actor.slot}:${actor.actorKey}`} actor={actor} isInspector={isInspector} />
        ))}
      </StageBackdrop>
      <PreviewFrameLayers overlayImage={d.overlayImage} frameImage={d.frameImage} letterbox={d.letterbox} />
      {artButton}

      {lines.length > 1 && (
        <span className="absolute left-1.5 top-1.5 z-10 border border-accent/45 tone-panel-90 px-1.5 py-0.5 font-data text-[9px] font-bold text-accent">
          {isInspector ? `Line ${idx + 1} / ${lines.length}` : `${lines.length} lines`}
        </span>
      )}

      <div className="relative z-10 border-l-2 border-l-accent tone-panel-90 px-2.5 py-1.5 backdrop-blur-xs">
        {speaker && (
          <div className="flex items-center justify-between gap-1">
            <span className="truncate font-display text-[11px] font-bold text-accent">{speaker}</span>
            <span className="shrink-0 font-label text-[8px] uppercase text-faint">{side}</span>
          </div>
        )}
        <p className={cn('line-clamp-3 font-serif leading-snug text-ink', isInspector ? 'text-[12px]' : 'text-[10px]')}>
          {activeLine?.text?.trim() || 'Spoken dialogue line…'}
        </p>
      </div>
      <VisualEffectsLayer
        effects={stageState.effects}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ={isInspector ? 'z-[65]' : null}
        targetRef={ref}
        triggerKey={`${idx}:${impactReplayTick}`}
        listenBus={false}
      />
    </div>
  )
}
registerNodePreview({ kind: 'scene_line', supportsArt: true, Component: SceneLinePreview })

function StoryScrollPreview({ node, isInspector, impactReplayTick = 0, artButton }: NodePreviewProps) {
  const d = node.data
  const ref = useRef<HTMLDivElement>(null)
  const choices = d.choices ?? []
  const maxVisible = isInspector ? 4 : 2

  return (
    <div ref={ref} className="group/vis relative flex h-full w-full flex-col justify-between overflow-hidden bg-bg p-2.5">
      <StageBackdrop
        backdropImage={d.image}
        darken={d.image ? 'medium' : 'deep'}
        camera={d.camera}
        cameraMove={d.cameraMove}
      />
      <PreviewFrameLayers overlayImage={d.overlayImage} frameImage={d.frameImage} letterbox={d.letterbox} />
      {artButton}

      <div className="relative z-10 flex min-h-0 flex-col gap-0.5 pr-6">
        <div className="flex items-center gap-1 font-label text-[8.5px] font-bold caps-10 text-accent">
          <ScrollText className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">{d.subtitle?.trim() || 'STORY SCROLL'}</span>
        </div>
        <p className={cn('line-clamp-3 font-serif leading-snug text-ink', isInspector ? 'text-[12.5px]' : 'text-[10.5px]')}>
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
                className="flex max-w-[130px] items-center gap-1 border border-accent/45 tone-panel-90 px-1.5 py-0.5 text-[9.5px] font-semibold text-ink"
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
      <VisualEffectsLayer
        effects={d.effects}
        weather={d.weather}
        moodPreset={d.moodPreset}
        moodStrength={d.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ={isInspector ? 'z-[65]' : null}
        targetRef={ref}
        triggerKey={impactReplayTick}
        listenBus={false}
      />
    </div>
  )
}
registerNodePreview({ kind: 'story_scroll', supportsArt: true, Component: StoryScrollPreview })
