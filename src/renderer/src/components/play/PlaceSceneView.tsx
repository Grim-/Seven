import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BedDouble,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crown,
  DoorOpen,
  Film,
  Flame,
  ImagePlus,
  KeyRound,
  MapPin,
  MessageCircle,
  PackageOpen,
  ScrollText,
  Sparkles,
  Store
} from 'lucide-react'
import { Body, remainsOf } from '@shared/game/components'
import { OPEN_REST } from '@shared/game/interfaces'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import type { SaveAtmosphereState } from '@shared/game/weather'
import { resolvePlaceNav, resolveZoneStack, type PlacePassageOption } from '@shared/game/zones'
import type { PlaceVisitor, WorldMapUse } from '@shared/maps'
import type { Storyboard } from '@shared/game/storyboards'
import type { WorldEntity } from '@shared/world'
import { mergeStageSets, readPlaceStage } from '@shared/stageSet'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import { showName } from '@shared/ids'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { cn } from '../../lib/cn'
import { useLive } from '../../lib/useLive'
import { toast } from '../../store/toasts'
import { applyStageAudio, clearPlayAudio, setPlayAmbience, setPlayMusic } from '../../store/audio'
import { VisualEffectsLayer } from '../backdrop/VisualEffectsLayer'
import { Markdown } from '../chat/Markdown'
import {
  CharacterStandee,
  StageBackdrop,
  openArtMenu,
  persistNpcPortrait,
  persistPlaceBackdrop,
  type StageDayPhase
} from './stageVisuals'
import { STAGE_DIRECTION_SPEAKER } from './hud/AgentNarrationStream'
import { useDialogue } from './dialogue/dialogueStore'
import { usePlayMode } from './state/playModeStore'
import { StagePropsLayer } from './storyboard/StagePropsLayer'
import { runPlayStoryboard } from './storyboard/runPlayStoryboard'
import { usePlayPlacePropHandler } from './usePlayPlacePropHandler'
import { useEscapeLayer } from '../../lib/escape'

interface PlaceSceneViewProps {
  world: string
  save: GameSave | null
  /** The weather set where the party is. */
  atmosphere: SaveAtmosphereState | null
  mapUse: WorldMapUse | null
  placeKey: string
  places: Record<string, WorldEntity>
  regions: Record<string, WorldEntity>
  here: Record<string, PlaceVisitor[]>
  player: string | null
  catalog: Catalog | null
  fallbackBackdropImage?: string | null
  dayPhase: StageDayPhase
  clockLabel: string | null
  onNavigatePlace: (nextPlaceKey: string, travelMinutes?: number) => Promise<void>
  onOpenScreen: (screen: string, sheet?: string) => void
  onStepOutside: () => void
}

function backdropOf(place: WorldEntity | null | undefined): string | null {
  const stageBackdrop = place ? readPlaceStage(place)?.backdrop : undefined
  if (stageBackdrop && stageBackdrop.trim()) return stageBackdrop.trim()
  const raw = place?.Backdrop ?? place?.backdrop ?? place?.SceneImage ?? place?.Image ?? place?.image
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null
}

/**
 * Full-viewport Illustrated Place Scene Stage (*Hades* × *BG3* × Seven `ShellFace`).
 * Turns Places (Inns, Taverns, Keeps, Campsites, Temples, nested rooms) into living
 * visual stages with live MoodGlow lighting, ambient soundscapes, unboxed occupants,
 * and diegetic room-to-room navigation (`Places_inside` & `Exits` with selective `travelMinutes`).
 */
export function PlaceSceneView({
  world,
  save,
  atmosphere,
  mapUse,
  placeKey,
  places,
  regions,
  here,
  player,
  catalog,
  fallbackBackdropImage,
  dayPhase,
  clockLabel,
  onNavigatePlace,
  onOpenScreen,
  onStepOutside
}: PlaceSceneViewProps) {
  const [plaqueExpanded, setPlaqueExpanded] = useState(false)
  const [travelBusy, setTravelBusy] = useState<string | null>(null)
  const enterShop = usePlayMode((s) => s.enterShop)
  const enterCommandTable = usePlayMode((s) => s.enterCommandTable)
  const openRestModal = usePlayMode((s) => s.openRestModal)
  const openLootModal = usePlayMode((s) => s.openLootModal)
  const openConversation = useDialogue((s) => s.openConversation)

  const worldNpcs = useLive<WorldNpc[]>(
    () => engine('npcs.list', { world, layer: 'play' }),
    ['npcs.changed', 'saves.changed'],
    [world]
  ) ?? []

  const worldStoryboards =
    useLive<Storyboard[]>(
      () => engine('storyboards.list', { world }).catch((err) => (noteFailure('worlds', 'Could not load storyboards')(err), [])),
      'storyboards.changed',
      [world]
    ) ?? []

  const manualStoryboards = useMemo(
    () => worldStoryboards.filter((b) => b.trigger.on === 'manual' && b.trigger.refId === placeKey),
    [worldStoryboards, placeKey]
  )

  const place = places[placeKey] ?? null
  const placeStage = useMemo(() => readPlaceStage(place), [place])
  const placeTitle = String(place?.Name || placeKey)
  const looks = typeof place?.Looks === 'string' ? place.Looks.trim() : ''
  const nowText = typeof place?.Now === 'string' ? place.Now.trim() : ''

  const zoneStack = useMemo(
    () =>
      resolveZoneStack({
        spot: null,
        use: mapUse,
        regions,
        places,
        placeKey
      }),
    [mapUse, regions, places, placeKey]
  )

  const nav = useMemo(
    () => resolvePlaceNav(placeKey, places, save?.flags ?? {}),
    [placeKey, places, save?.flags]
  )

  const stageRef = useRef<HTMLDivElement>(null)
  const sceneBackdrop = backdropOf(place) ?? fallbackBackdropImage ?? null
  const activeEffects = useMemo(
    () =>
      mergeStageSets(placeStage, {
        effects: [
          ...(zoneStack.atmosphere?.effects ?? []),
          ...(atmosphere?.effects ?? [])
        ]
      })?.effects ?? [],
    [placeStage, zoneStack.atmosphere?.effects, atmosphere?.effects]
  )
  const activeWeather = atmosphere?.weather || zoneStack.atmosphere?.weather || null
  const activeMoodPreset = atmosphere?.moodPreset || zoneStack.atmosphere?.moodPreset
  const activeMoodStrength = atmosphere?.moodStrength ?? zoneStack.atmosphere?.moodStrength
  const darkenLevel: 'light' | 'medium' | 'deep' =
    placeStage?.dim !== undefined ? (placeStage.dim >= 0.55 ? 'deep' : placeStage.dim <= 0.25 ? 'light' : 'medium') : 'light'

  const handlePropInteract = usePlayPlacePropHandler({
    world,
    saveId: save?.id ?? null,
    mapId: mapUse?.map ?? null,
    placeKey,
    playerSheet: player,
    flags: save?.flags ?? {}
  })

  const musicTrack = zoneStack.atmosphere?.musicTrack || zoneStack.atmosphere?.ambientTrack || null
  const ambienceTrack = zoneStack.atmosphere?.ambienceTrack || null
  useEffect(() => {
    if (placeStage?.audio) return applyStageAudio(placeStage.audio)
    if (!musicTrack && !ambienceTrack) return
    if (musicTrack) setPlayMusic(musicTrack)
    if (ambienceTrack) setPlayAmbience(ambienceTrack)
    return () => clearPlayAudio()
  }, [placeStage?.audio, musicTrack, ambienceTrack])

  // Escape steps outside cleanly when dialogue isn't open
  const talking = useDialogue((s) => s.conversationOpen || Boolean(s.activeNode))
  useEscapeLayer(!talking, onStepOutside)

  const visitors = useMemo(() => {
    const raw = here[placeKey] ?? []
    return raw.filter((v) => v.sheet !== player)
  }, [here, placeKey, player])

  const npcByActorId = useMemo(() => {
    const map = new Map<string, WorldNpc>()
    for (const n of worldNpcs) {
      map.set(n.id, n)
      map.set(`${world}/npc/${n.id}`, n)
    }
    return map
  }, [worldNpcs, world])

  const handlePassage = async (passage: PlacePassageOption) => {
    if (passage.locked) {
      toast.info(passage.label, passage.lockedMessage ?? undefined)
      return
    }
    if (travelBusy) return
    setTravelBusy(passage.targetKey)
    try {
      await onNavigatePlace(passage.targetKey, passage.travelMinutes)
    } catch (err) {
      failed(`Could not enter ${passage.targetName}`)(err)
    } finally {
      setTravelBusy(null)
    }
  }

  const canRestHere = Boolean(zoneStack.safety?.safeForRest || nav.scene?.allowCamp || nav.campSite)
  const puzzle = zoneStack.puzzle
  const puzzleSolved = Boolean(puzzle?.solvedFlag && save?.flags?.[puzzle.solvedFlag])
  const proseText = [nav.scene?.entryNote, looks, nowText].filter(Boolean).join('\n\n')

  return (
    <div ref={stageRef} className="relative flex h-full w-full flex-col overflow-hidden bg-bg select-none">
      {/* FULL-BLEED PAINTED PLACE BACKDROP + STAGE CAMERA RIG + INTERACTIVE STAGE PROPS */}
      <StageBackdrop
        backdropImage={sceneBackdrop}
        ambientImage={visitors[0]?.image ?? null}
        dayPhase={dayPhase}
        darken={darkenLevel}
        blurBackdrop={Boolean(placeStage?.blur)}
        camera={placeStage?.camera ?? null}
      >
        {placeStage?.props?.length ? (
          <>
            <StagePropsLayer
              props={placeStage.props}
              zBand="behind_cast"
              triggerKey={placeKey}
              flags={save?.flags ?? {}}
              onInteract={handlePropInteract}
              className="z-[1]"
            />
            <StagePropsLayer
              props={placeStage.props}
              zBand="over_cast"
              triggerKey={placeKey}
              flags={save?.flags ?? {}}
              onInteract={handlePropInteract}
              className="z-[6]"
            />
          </>
        ) : null}
      </StageBackdrop>

      {placeStage?.props?.length ? (
        <StagePropsLayer
          props={placeStage.props}
          zBand="over_ui"
          triggerKey={placeKey}
          flags={save?.flags ?? {}}
          onInteract={handlePropInteract}
          className="z-[26]"
        />
      ) : null}

      {/* SPLIT-PASS MULTI-EFFECT VISUAL STACK (Lighting z-[1], Atmosphere/Lens z-[15] above standees z-10 & below UI z-20, Impact z-[45]) */}
      <VisualEffectsLayer
        effects={activeEffects}
        weather={activeWeather}
        moodPreset={activeMoodPreset}
        moodStrength={activeMoodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ="z-[45]"
        targetRef={stageRef}
        busScope="play"
      />

      {/* FRAMELESS TOP CREST BAR (REGION BREADCRUMB + PLACE TITLE + SCENE ART + STEP OUTSIDE) */}
      <div className="relative z-20 flex items-start justify-between gap-4 px-5 pt-4">
        <div
          className="flex min-w-0 flex-col gap-0.5"
          style={{ textShadow: '0 2px 14px color-mix(in srgb, var(--color-canvas) 95%, transparent)' }}
        >
          <div className="flex items-center gap-2 text-[11px] font-medium text-accent/90">
            <Compass className="h-3.5 w-3.5 shrink-0" />
            <span>
              {[zoneStack.regionName, nav.parentName].filter(Boolean).join(' › ') || 'Location'}
            </span>
            {clockLabel && <span className="text-dim">· {clockLabel}</span>}
          </div>
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[0.03em] text-ink">
            {placeTitle}
          </h1>
          {nav.scene?.subtitle && (
            <p className="font-serif text-[13px] italic text-ink/80">{nav.scene.subtitle}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) =>
              openArtMenu(e, {
                title: `${placeTitle} · Scene Art`,
                prompt: `Atmospheric illustrated RPG interior or location scene: ${placeTitle}. ${looks || nowText || ''}`.trim(),
                currentImage: sceneBackdrop,
                onPicked: async (assetId) => {
                  await persistPlaceBackdrop(world, placeKey, assetId)
                }
              })
            }
            className="shell-slate flex h-9 items-center gap-1.5 px-3 font-ui text-[11.5px] font-semibold text-dim transition-all hover:-translate-y-0.5 hover:text-accent cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Scene Art
          </button>

          <button
            type="button"
            onClick={onStepOutside}
            className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-accent/80 px-3.5 font-display text-[12px] font-bold text-ink transition-all hover:-translate-y-0.5 hover:text-accent cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Step Outside
          </button>
        </div>
      </div>

      {/* UNBOXED OCCUPANT STANDEES STANDING LIVE IN THE ROOM */}
      <div className="relative z-10 flex min-h-0 flex-1 items-end justify-center gap-4 px-6 pb-2 pt-4 overflow-hidden">
        {visitors.length > 0 ? (
          visitors.slice(0, 5).map((v) => {
            const npcRef = splitNpcRef(v.sheet)
            const npc = npcByActorId.get(v.sheet) ?? (npcRef ? npcByActorId.get(npcRef.id) : undefined) ?? null
            const isDead = Boolean(
              npc?.dead ||
              (npc?.game && catalog && GameEntity.fromRecord(npc.game, catalog).comp(Body)?.isDead)
            )
            const mortality = npc ? remainsOf(npc.game, catalog) : null
            const merchant = !isDead ? npc?.roles?.merchant : undefined
            const innkeeper = !isDead ? npc?.roles?.innkeeper : undefined
            const displayName = showName(v.name)

            return (
              <div
                key={v.sheet}
                className="group relative flex h-full max-h-[56vh] w-[min(230px,26vw)] flex-col items-center justify-end"
              >
                <div
                  onClick={() => openConversation(v.sheet, displayName)}
                  className="h-full w-full cursor-pointer transition-transform duration-200 group-hover:-translate-y-1.5"
                >
                  <CharacterStandee
                    image={v.image ?? npc?.image ?? null}
                    name={displayName}
                    fallen={isDead}
                    align="center"
                    onArtAction={
                      npc
                        ? (e) => {
                            e.stopPropagation()
                            openArtMenu(e, {
                              title: `${displayName} · Portrait`,
                              prompt: `Illustrated character portrait: ${displayName}. ${npc.values?.Appearance || npc.values?.Identity || ''}`.trim(),
                              currentImage: v.image ?? npc.image ?? null,
                              onPicked: async (assetId) => {
                                await persistNpcPortrait(world, v.sheet, npc, assetId)
                              }
                            })
                          }
                        : undefined
                    }
                  />
                </div>

                {/* Sculpted Name & Direct Role Crests anchored smoothly at standee feet */}
                <div className="relative z-20 -mt-10 flex flex-col items-center gap-1.5">
                  <div className="shell-slate px-3 py-1 text-center shadow-lg">
                    <span className="font-display text-[12.5px] font-bold text-ink">{displayName}</span>
                    {isDead && <span className="ml-1.5 font-ui text-[10px] font-semibold text-alert">Fallen</span>}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {!isDead && (
                      <button
                        type="button"
                        onClick={() => openConversation(v.sheet, displayName)}
                        className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 font-ui text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
                      >
                        <MessageCircle className="h-3 w-3" />
                        Talk
                      </button>
                    )}
                    {merchant && npc && (
                      <button
                        type="button"
                        onClick={() =>
                          enterShop({
                            shopKey: `npc:${npc.id}`,
                            merchantSheet: v.sheet,
                            title: merchant.shopTitle || `${displayName}'s Wares`,
                            tableId: merchant.tableId || npc.lootTableId || '',
                            staticStock: merchant.staticStock,
                            buyRate: merchant.buyRate ?? 1,
                            sellRate: merchant.sellRate ?? 0.5,
                            intro: merchant.intro,
                            backdropImage: merchant.backdropImage ?? sceneBackdrop,
                            returnTo: 'explore'
                          })
                        }
                        className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-warn px-2.5 font-ui text-[11px] font-semibold text-ink hover:text-warn cursor-pointer"
                      >
                        <Store className="h-3 w-3" />
                        Trade
                      </button>
                    )}
                    {innkeeper && npc && (
                      <button
                        type="button"
                        onClick={() =>
                          openRestModal({
                            label: innkeeper.innName || `${placeTitle} · Lodging`,
                            allowShort: true,
                            allowLong: true,
                            costGold: innkeeper.costGold ?? 5,
                            setsRespawn: innkeeper.setsRespawn ?? true,
                            wellRestedBuff: innkeeper.wellRestedBuff ?? '',
                            safe: true,
                            map: mapUse?.map,
                            placeKey
                          })
                        }
                        className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-ok px-2.5 font-ui text-[11px] font-semibold text-ink hover:text-ok cursor-pointer"
                      >
                        <BedDouble className="h-3 w-3" />
                        Room
                      </button>
                    )}
                    {isDead && mortality?.lootable && (
                      <button
                        type="button"
                        onClick={() => openLootModal({ sourceKind: 'npc', npcSheet: v.sheet, title: `Fallen · ${displayName}` })}
                        className="shell-slate flex h-7 items-center gap-1 border-l-2 border-l-accent px-2.5 font-ui text-[11px] font-semibold text-ink hover:text-accent cursor-pointer"
                      >
                        <PackageOpen className="h-3 w-3" />
                        Loot
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        ) : (
          <div
            className="mb-12 text-center font-serif text-[14px] italic text-ink/70"
            style={{ textShadow: '0 2px 10px color-mix(in srgb, var(--color-canvas) 95%, transparent)' }}
          >
            The space is quiet for now.
          </div>
        )}
      </div>

      {/* LOWER ILLUSTRATED STAGE DECK: DIEGETIC ROOM NAVIGATOR + FLUID STORY PLAQUE */}
      <div className="relative z-20 mx-auto flex w-full max-w-5xl flex-col gap-2.5 px-5 pb-4">
        {/* DIEGETIC SUB-PLACE & PASSAGEWAY NAVIGATOR (`Places_inside` & `Exits`) */}
        {nav.passages.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {nav.passages.map((passage) => (
              <button
                key={`${passage.kind}:${passage.targetKey}`}
                type="button"
                disabled={travelBusy !== null}
                onClick={() => void handlePassage(passage)}
                className={cn(
                  'shell-slate group flex items-center gap-2 px-3.5 py-2 text-left transition-all duration-150 cursor-pointer',
                  passage.locked
                    ? 'border-l-2 border-l-alert/70 opacity-75'
                    : passage.isMapPortal
                      ? 'border-l-2 border-l-tint-cyan hover:-translate-y-0.5'
                      : passage.kind === 'parent'
                        ? 'border-l-2 border-l-dim hover:-translate-y-0.5'
                        : 'border-l-2 border-l-accent/80 hover:-translate-y-0.5'
                )}
              >
                {passage.locked ? (
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-alert" />
                ) : passage.isMapPortal ? (
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-tint-cyan" />
                ) : passage.kind === 'parent' ? (
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-dim" />
                ) : (
                  <DoorOpen className="h-3.5 w-3.5 shrink-0 text-accent" />
                )}

                <span className="font-display text-[12.5px] font-bold text-ink group-hover:text-accent">
                  {travelBusy === passage.targetKey ? 'Entering…' : passage.label}
                </span>

                {passage.travelMinutes > 0 && (
                  <span className="inline-flex items-center gap-1 font-data text-[10.5px] text-dim">
                    <Clock className="h-3 w-3" />
                    {passage.travelMinutes}m
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* FLUID-EXPANDING LOWER STORY PLAQUE + PLACE ACTION EMBLEMS */}
        <div
          className={cn(
            'shell-slate flex flex-col border-t-2 border-t-accent/70 shadow-2xl transition-all duration-300',
            plaqueExpanded ? 'max-h-[56vh]' : 'max-h-[26vh]'
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line/25 px-4 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openConversation(null, placeTitle)}
                className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-accent px-3 font-display text-[11.5px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Speak to Room
              </button>

              <button
                type="button"
                onClick={() => openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')}
                className="shell-slate flex h-8 items-center gap-1.5 px-3 font-ui text-[11.5px] font-semibold text-dim hover:text-ink cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Stage Direction
              </button>

              {canRestHere && (
                <button
                  type="button"
                  onClick={() =>
                    openRestModal({
                      label: nav.campSite?.label || `${placeTitle} · Rest`,
                      allowShort: true,
                      ...((nav.campSite ?? zoneStack.safety)?.restTerms() ?? OPEN_REST),
                      map: mapUse?.map,
                      placeKey
                    })
                  }
                  className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-ok px-3 font-ui text-[11.5px] font-semibold text-ink hover:text-ok cursor-pointer"
                >
                  <Flame className="h-3.5 w-3.5 text-accent" />
                  Rest Here
                </button>
              )}

              {nav.commandTable && (
                <button
                  type="button"
                  onClick={() =>
                    enterCommandTable({
                      title: nav.commandTable!.title || `${placeTitle} · Command Table`,
                      subtitle: nav.commandTable!.subtitle || undefined,
                      factionId: nav.commandTable!.factionId,
                      requiredRank: nav.commandTable!.requiredRank,
                      backdropImage: nav.commandTable!.backdropImage || sceneBackdrop,
                      returnTo: 'place',
                      returnPlaceKey: placeKey
                    })
                  }
                  className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-warn px-3 font-display text-[11.5px] font-bold text-ink hover:text-warn cursor-pointer"
                >
                  <Crown className="h-3.5 w-3.5 text-warn" />
                  {nav.commandTable.title || 'War Table'}
                </button>
              )}

              {nav.scene?.allowNoticeBoard && (
                <button
                  type="button"
                  onClick={() => onOpenScreen('chronicle')}
                  className="shell-slate flex h-8 items-center gap-1.5 px-3 font-ui text-[11.5px] font-semibold text-ink hover:text-accent cursor-pointer"
                >
                  <ScrollText className="h-3.5 w-3.5 text-accent" />
                  Notice Board
                </button>
              )}

              {manualStoryboards.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() =>
                    void runPlayStoryboard({
                      world,
                      title: b.title || b.id,
                      binding: { storyboardId: b.id },
                      actorSheet: player
                    })
                  }
                  className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-secondary-ink px-3 font-display text-[11.5px] font-bold text-ink hover:text-accent cursor-pointer"
                >
                  <Film className="h-3.5 w-3.5 text-secondary-ink" />
                  {b.title || b.id}
                </button>
              ))}
            </div>

            {proseText && (
              <button
                type="button"
                onClick={() => setPlaqueExpanded((v) => !v)}
                className="flex items-center gap-1 font-ui text-[11px] font-medium text-dim hover:text-ink cursor-pointer"
              >
                {plaqueExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                {plaqueExpanded ? 'Compact' : 'Expand'}
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {proseText ? (
              <Markdown text={proseText} className="font-serif text-[14px] leading-relaxed text-ink/90" />
            ) : (
              <p className="font-serif text-[13.5px] italic text-dim">
                You stand within {placeTitle}. Speak to anyone present, step into an adjoining room, or direct the scene.
              </p>
            )}

            {puzzle && !puzzleSolved && (puzzle.title || puzzle.prompt) && (
              <div className="mt-3 border-l-2 border-l-secondary-ink/70 bg-secondary-ink/[0.06] px-3 py-2">
                <div className="font-display text-[12px] font-bold text-secondary-ink">
                  {puzzle.title || 'Trial in this Place'}
                </div>
                {puzzle.prompt && (
                  <p className="mt-0.5 font-serif text-[13px] leading-snug text-ink/85">{puzzle.prompt}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
