import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { StageProp, StoryNode } from '@shared/game/storyboards'
import type { StageCamera } from '@shared/stageCamera'
import { mergeStageSets } from '@shared/stageSet'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { applyStageAudio } from '../../../store/audio'
import { VisualEffectsLayer } from '../../backdrop/VisualEffectsLayer'
import { AssetMedia } from '../../pictures/AssetMedia'
import { usePlaceStage } from '../../worlds/usePlaceStage'
import { StageBackdrop, type StageDayPhase } from '../stageVisuals'
import { StagePropsLayer } from './StagePropsLayer'
import { StageAdvanceTell } from './StageAdvanceTell'
import type { MoodScopeState } from './types'

/**
 * Shared Storyboard stage shell with verified z-band ordering:
 *   StageBackdrop (z-0) → Lighting (z-[1]) → Standees (z-[2]) → overlayImage (z-[3]) →
 *   frameImage (z-[4]) → letterbox + Lens treatments (z-[5], semantic `bg-bg`) → Dialogue/Choice Plaque (z-10) →
 *   Atmosphere particles (z-[15]) → Impact FX (z-[65], below StageFxHost transition cover z-[70]).
 */
export function StageShell({
  node,
  dayPhase,
  activeMoodScope,
  activeWeather = null,
  ambientImage = null,
  backdropImage = null,
  camera = null,
  effects = null,
  replaceEffects = false,
  props: stageProps = null,
  replaceProps = false,
  flags,
  onInteractProp,
  sceneLayer = null,
  triggerKey,
  listenBus = true,
  darken = 'deep',
  className,
  onClick,
  children
}: {
  node: StoryNode
  dayPhase: StageDayPhase
  activeMoodScope: MoodScopeState | null
  activeWeather?: string | null
  ambientImage?: string | null
  backdropImage?: string | null
  /** Optional per-beat/per-line camera override; falls back to `node.data.camera`. */
  camera?: StageCamera | null
  /** Optional per-beat/per-line visual effects stacked onto `node.data.effects`. */
  effects?: readonly VisualEffectInstance[] | null
  /** When true, `effects` is already fully resolved (including Beat persistence & removals) and replaces `node.data.effects` / legacy weather & mood props. */
  replaceEffects?: boolean
  /** Optional resolved free-placed stage props (images, text signs, animated gags, clickable image choices). */
  props?: readonly StageProp[] | null
  /** When true, `props` replaces `node.data.props` (used by `scene_line` after Beat carryover resolution). */
  replaceProps?: boolean
  /** Live story flags/vars used for prop gating and `{{var}}` text interpolation. */
  flags?: Record<string, string | number | boolean>
  /** Click callback for interactive Stage Props (`branch`, `trigger_fx`, `agent_action`). */
  onInteractProp?: (prop: StageProp) => void
  /** Optional scene-space stage actors / standees rendered inside `StageCameraRig` so camera zooms frame characters directly. */
  sceneLayer?: ReactNode
  /** Changing this key replays one-shot impact effects for the current beat/line. */
  triggerKey?: string | number
  /** Disable global bus listening on isolated editor preview cards. */
  listenBus?: boolean
  darken?: 'medium' | 'deep'
  className: string
  onClick?: () => void
  children: ReactNode
}) {
  const shellRef = useRef<HTMLDivElement>(null)
  const placeRef = node.data.stageSource === 'place' ? node.data.stagePlaceRef : null
  const resolvedPlace = usePlaceStage(placeRef)
  const placeStage = resolvedPlace?.stage

  useEffect(() => {
    if (!placeStage?.audio || !listenBus) return
    return applyStageAudio(placeStage.audio)
  }, [placeStage?.audio, listenBus])

  const mergedStage = useMemo(
    () =>
      mergeStageSets(placeStage, {
        backdrop: backdropImage ?? node.data.image ?? undefined,
        camera: camera ?? node.data.camera ?? undefined,
        effects: node.data.effects,
        props: node.data.props
      }),
    [placeStage, backdropImage, node.data.image, camera, node.data.camera, node.data.effects, node.data.props]
  )

  const mergedEffects = useMemo(() => {
    if (replaceEffects) return effects ?? []
    const base = mergedStage?.effects ?? []
    const extra = effects ?? []
    if (!base.length) return extra
    if (!extra.length) return base
    const byId = new Map<string, VisualEffectInstance>()
    for (const e of base) byId.set(e.id, e)
    for (const e of extra) byId.set(e.id, e)
    return [...byId.values()]
  }, [replaceEffects, mergedStage?.effects, effects])

  const effectiveWeather = replaceEffects ? null : (node.data.weather ?? activeWeather ?? null)
  const resolvedProps = replaceProps ? (stageProps ?? []) : (stageProps ?? mergedStage?.props ?? [])
  const propTrigger = triggerKey ?? node.id

  return (
    <div ref={shellRef} onClick={onClick} className={className}>
      <StageBackdrop
        backdropImage={mergedStage?.backdrop ?? null}
        ambientImage={ambientImage}
        dayPhase={dayPhase}
        darken={darken}
        camera={mergedStage?.camera ?? null}
        cameraMove={node.data.cameraMove}
      >
        <StagePropsLayer
          props={resolvedProps}
          zBand="behind_cast"
          triggerKey={propTrigger}
          flags={flags}
          onInteract={onInteractProp}
          className="z-[1]"
        />
        {sceneLayer}
        <StagePropsLayer
          props={resolvedProps}
          zBand="over_cast"
          triggerKey={propTrigger}
          flags={flags}
          onInteract={onInteractProp}
          className="z-[6]"
        />
      </StageBackdrop>
      {node.data.overlayImage && (
        <AssetMedia
          id={node.data.overlayImage}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover"
        />
      )}
      {node.data.frameImage && (
        <AssetMedia
          id={node.data.frameImage}
          className="pointer-events-none absolute inset-0 z-[4] h-full w-full object-fill"
        />
      )}
      {node.data.letterbox && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-[9%] bg-bg" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[9%] bg-bg" />
        </>
      )}
      {children}
      <StageAdvanceTell />
      <StagePropsLayer
        props={resolvedProps}
        zBand="over_ui"
        triggerKey={propTrigger}
        flags={flags}
        onInteract={onInteractProp}
        className="z-[12]"
      />
      <VisualEffectsLayer
        effects={mergedEffects}
        weather={effectiveWeather}
        moodPreset={replaceEffects ? undefined : (node.data.moodPreset ?? activeMoodScope?.preset)}
        moodStrength={replaceEffects ? undefined : (node.data.moodStrength ?? activeMoodScope?.strength ?? 0.35)}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        lensZ="z-[5]"
        impactZ="z-[65]"
        targetRef={shellRef}
        triggerKey={triggerKey ?? node.id}
        busScope="storyboard"
        listenBus={listenBus}
      />
    </div>
  )
}
