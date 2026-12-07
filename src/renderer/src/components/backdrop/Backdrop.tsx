import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ImageIcon } from 'lucide-react'
import { hasStageAudioPatch, type StageAudioPatch } from '@shared/audio'
import type { Backdrop } from '@shared/types'
import { resolveWeatherDef } from '@shared/game/weather'
import { isDefaultStageCamera, type StageCamera } from '@shared/stageCamera'
import { resolveActiveEffects, type VisualEffectInstance } from '@shared/visualEffects'
import { useAsset, useData, assetUrl } from '../../store/data'
import { useBackdrops } from '../../store/backdrops'
import { useApp } from '../../store/app'
import { applyStageAudio, clearPlayAudio } from '../../store/audio'
import { toast } from '../../store/toasts'
import { errorText } from '../../lib/format'
import { Button, Modal, Select, Slider, ShellTabs } from '../ui'
import { showName } from '@shared/ids'
import { SlideshowPlayer } from '../slideshow/SlideshowPlayer'
import { useSlideshows } from '../slideshow/useSlideshow'
import { PictureGrid } from '../pictures/PictureGrid'
import { AudioCuePanel } from '../shell/AudioCuePanel'
import { CameraDirectorPanel } from './CameraDirectorPanel'
import { StageCameraRig } from './StageCameraRig'
import { VisualEffectsLayer, triggerStageEffect } from './VisualEffectsLayer'
import { VisualEffectsPicker } from './VisualEffectsPicker'
import { BACKDROP_DIM, BACKDROP_SCOPES, clearAllBackdrops, setBackdrop, type BackdropScope, type SurfaceBackdropTarget } from './backdropActions'
import { setBoardSurfaceBackdrop, useBoardSurfaces } from '../chat/tabletopStore'
import { cn } from '../../lib/cn'
import { noteFailure } from '../../store/problems'
import { linearFill } from '../../lib/gradients'

export function GradientLayer({ fill }: { fill: string | undefined }) {
  return <div className="absolute inset-0" style={{ background: fill }} />
}

function ImageLayer({ id }: { id: string }) {
  const asset = useAsset(id, 'The backdrop')
  if (!asset) return null
  const url = assetUrl(asset)
  if (asset.kind === 'video') return <video src={url} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" />
  return <img src={url} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
}

export function BackdropLayer({ backdrop, className, skipAtmosphere = false }: { backdrop: Backdrop; className?: string; skipAtmosphere?: boolean }) {
  return (
    <div className={cn('pointer-events-none absolute inset-0 isolate overflow-hidden', className)} style={{ animation: 'reveal-fade 0.8s ease-out both' }}>
      <StageCameraRig camera={backdrop.camera}>
        {backdrop.colors.length > 0 && <GradientLayer fill={linearFill(backdrop.colors)} />}
        {backdrop.image && <ImageLayer id={backdrop.image} />}
        {backdrop.slideshow && <SlideshowPlayer id={backdrop.slideshow} controls={false} className="absolute inset-0" />}
      </StageCameraRig>
      {backdrop.dim > 0 && <div className="absolute inset-0 bg-scrim" style={{ opacity: backdrop.dim }} />}
      {!skipAtmosphere && (
        <VisualEffectsLayer
          effects={backdrop.effects}
          weather={backdrop.weather}
          moodPreset={backdrop.moodPreset}
          moodStrength={backdrop.moodStrength}
          lightingZ="z-[1]"
          atmosphereZ="z-[2]"
          impactZ={null}
          listenBus={false}
        />
      )}
    </div>
  )
}

export function AppBackdrop() {
  const backdrop = useApp((s) => s.settings?.backdrop ?? null)
  if (!backdrop) return null
  return <BackdropLayer backdrop={backdrop} className="z-0" />
}

export function ChatsBackdrop({ skipAtmosphere = false }: { skipAtmosphere?: boolean }) {
  const backdrop = useApp((s) => s.settings?.chatBackdrop ?? null)
  if (!backdrop) return null
  return <BackdropLayer backdrop={backdrop} skipAtmosphere={skipAtmosphere} />
}

function useActiveChatBackdrop(sessionId: string | null): Backdrop | null {
  const state = useBackdrops((s) => (sessionId ? s.chats[sessionId] : undefined))
  const [, tick] = useState(0)
  useEffect(() => {
    if (sessionId) void useBackdrops.getState().load(sessionId).catch(noteFailure('backdrop', 'Could not load the backdrop'))
  }, [sessionId])
  const until = state?.timed?.until ?? 0
  useEffect(() => {
    if (!until) return
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, until - Date.now()) + 50)
    return () => clearTimeout(timer)
  }, [until])
  return state?.timed && state.timed.until > Date.now() ? state.timed.backdrop : (state?.chat ?? null)
}

export function ChatBackdrop({ sessionId, skipAtmosphere = false }: { sessionId: string | null; skipAtmosphere?: boolean }) {
  const active = useActiveChatBackdrop(sessionId)
  if (!active) return null
  return <BackdropLayer backdrop={active} skipAtmosphere={skipAtmosphere} />
}

export interface ResolvedChatAtmosphere {
  weather: string | null
  moodPreset: string | null
  moodStrength: number
  effects: VisualEffectInstance[]
  audio: StageAudioPatch | null
  source: 'timed' | 'chat' | 'chats' | 'app' | null
}

/**
 * Resolves the effective live atmosphere for a chat across all scopes in priority order:
 * timed chat override → active chat → all chats default → whole app backdrop.
 */
export function useResolvedChatAtmosphere(sessionId: string | null): ResolvedChatAtmosphere {
  const state = useBackdrops((s) => (sessionId ? s.chats[sessionId] : undefined))
  const allChats = useApp((s) => s.settings?.chatBackdrop ?? null)
  const appBackdrop = useApp((s) => s.settings?.backdrop ?? null)
  const [, tick] = useState(0)
  useEffect(() => {
    if (sessionId) void useBackdrops.getState().load(sessionId).catch(noteFailure('backdrop', 'Could not load the backdrop'))
  }, [sessionId])
  const until = state?.timed?.until ?? 0
  useEffect(() => {
    if (!until) return
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, until - Date.now()) + 50)
    return () => clearTimeout(timer)
  }, [until])

  const timed = state?.timed && state.timed.until > Date.now() ? state.timed.backdrop : null
  const chat = state?.chat ?? null

  const pick = (b: Backdrop | null): boolean =>
    Boolean(b && (b.weather || b.moodPreset || b.effects?.length || hasStageAudioPatch(b.audio)))
  const chosen: { b: Backdrop | null; source: ResolvedChatAtmosphere['source'] } = pick(timed)
    ? { b: timed, source: 'timed' }
    : pick(chat)
      ? { b: chat, source: 'chat' }
      : pick(allChats)
        ? { b: allChats, source: 'chats' }
        : pick(appBackdrop)
          ? { b: appBackdrop, source: 'app' }
          : { b: null, source: null }

  const weather = chosen.b?.weather && chosen.b.weather !== 'clear' ? chosen.b.weather : null
  const moodPreset = chosen.b?.moodPreset && chosen.b.moodPreset !== 'none' ? chosen.b.moodPreset : null
  const weatherDef = resolveWeatherDef(weather)
  const moodStrength = chosen.b?.moodStrength ?? (moodPreset ? 0.35 : (weatherDef?.moodStrength ?? 0.35))
  const effects = useMemo(() => chosen.b?.effects ?? [], [chosen.b?.effects])
  const audio = chosen.b?.audio ?? null
  return { weather, moodPreset, moodStrength, effects, audio, source: chosen.source }
}

/**
 * Unified split-pass visual effects overlay for ALL Chat Views (Default, Tabletop, Cinema).
 * Mounts directly inside the Chat container at verified z-bands so Lighting stays behind prose,
 * Atmosphere & Lens float visibly above backdrops/portraits, and Impact FX stay below composer/modals.
 */
export function ChatAtmosphereOverlay({
  sessionId,
  lightingZ = 'z-[2]',
  atmosphereZ = 'z-[25]',
  impactZ = 'z-[35]'
}: {
  sessionId: string | null
  className?: string
  lightingZ?: string | null
  atmosphereZ?: string | null
  impactZ?: string | null
}) {
  const { weather, moodPreset, moodStrength, effects, audio } = useResolvedChatAtmosphere(sessionId)

  useEffect(() => {
    if (!hasStageAudioPatch(audio)) return
    const stopSfx = applyStageAudio(audio)
    return () => {
      stopSfx()
      clearPlayAudio()
    }
  }, [audio])

  if (!weather && !moodPreset && !effects.length) {
    return (
      <VisualEffectsLayer
        effects={effects}
        lightingZ={null}
        atmosphereZ={null}
        impactZ={impactZ}
        busScope="chat"
      />
    )
  }

  return (
    <VisualEffectsLayer
      effects={effects}
      weather={weather}
      moodPreset={moodPreset}
      moodStrength={moodStrength}
      lightingZ={lightingZ}
      atmosphereZ={atmosphereZ}
      impactZ={impactZ}
      busScope="chat"
    />
  )
}

export function SurfaceBackdrop({ dashboardId, surfaceId }: { dashboardId: string; surfaceId: string }) {
  const { state: surfaceState } = useBoardSurfaces(dashboardId)
  const rawBackdrop = surfaceState.slots.find((s) => s.id === surfaceId)?.backdrop ?? null
  const assets = useData((s) => s.assets)
  const missingAssets = useData((s) => s.missingAssets)
  const pages = useData((s) => s.pages)
  const slideshows = useSlideshows()

  const imageMissing = Boolean(
    rawBackdrop?.image &&
      (missingAssets[rawBackdrop.image] || (assets.length > 0 && !assets.some((a) => a.id === rawBackdrop.image))),
  )
  const slideshowMissing = Boolean(
    rawBackdrop?.slideshow &&
      pages.length > 0 &&
      !slideshows.some((s) => s.id === rawBackdrop.slideshow),
  )

  useEffect(() => {
    if (!rawBackdrop || (!imageMissing && !slideshowMissing)) return
    const nextImage = imageMissing ? null : rawBackdrop.image
    const nextSlideshow = slideshowMissing ? null : rawBackdrop.slideshow
    const next: Backdrop | null =
      rawBackdrop.colors.length ||
      nextImage ||
      nextSlideshow ||
      rawBackdrop.weather ||
      rawBackdrop.moodPreset ||
      rawBackdrop.effects?.length ||
      rawBackdrop.camera
        ? { ...rawBackdrop, image: nextImage, slideshow: nextSlideshow }
        : null
    setBoardSurfaceBackdrop(dashboardId, surfaceId, next)
  }, [dashboardId, surfaceId, rawBackdrop, imageMissing, slideshowMissing])

  if (!rawBackdrop) return null
  const active: Backdrop | null =
    rawBackdrop.colors.length ||
    (!imageMissing && rawBackdrop.image) ||
    (!slideshowMissing && rawBackdrop.slideshow) ||
    rawBackdrop.weather ||
    rawBackdrop.moodPreset ||
    rawBackdrop.effects?.length ||
    rawBackdrop.camera
      ? {
          ...rawBackdrop,
          image: imageMissing ? null : rawBackdrop.image,
          slideshow: slideshowMissing ? null : rawBackdrop.slideshow,
        }
      : null
  if (!active) return null
  return <BackdropLayer backdrop={active} skipAtmosphere />
}


const PRESETS = ['#0b0d12', '#1a0f2e', '#0f2a2e', '#2e1a0f', '#2e0f17', '#0f1f3a', '#1f2e0f', '#333333']

export function BackdropPicker({
  sessionId,
  surfaceTarget,
  initialScope,
  onClose,
}: {
  sessionId: string | null
  surfaceTarget?: SurfaceBackdropTarget | null
  initialScope?: BackdropScope
  onClose: () => void
}) {
  const assets = useData((s) => s.assets)
  const images = assets.filter((a) => a.kind === 'image' || a.kind === 'video').map((a) => a.id)
  const { state: surfaceState } = useBoardSurfaces(surfaceTarget?.dashboardId ?? null)
  const surfaceBackdrop = surfaceTarget ? (surfaceState.slots.find((s) => s.id === surfaceTarget.surfaceId)?.backdrop ?? null) : null
  const chatState = useBackdrops((s) => (sessionId ? s.chats[sessionId] : undefined))
  const appBackdrop = useApp((s) => s.settings?.backdrop ?? null)
  const allChatsBackdrop = useApp((s) => s.settings?.chatBackdrop ?? null)
  const timedBackdrop = chatState?.timed && chatState.timed.until > Date.now() ? chatState.timed.backdrop : null
  const chatBackdrop = chatState?.chat ?? null

  useEffect(() => {
    if (sessionId && !chatState) {
      void useBackdrops.getState().load(sessionId).catch(noteFailure('backdrop', 'Could not load the backdrop'))
    }
  }, [sessionId, chatState])

  const backdropForScope = (targetScope: BackdropScope): Backdrop | null => {
    if (targetScope === 'surface') return surfaceBackdrop
    if (targetScope === 'chat') return chatBackdrop
    if (targetScope === 'timed') return timedBackdrop
    if (targetScope === 'chats') return allChatsBackdrop
    return appBackdrop
  }

  const availableScopes: BackdropScope[] = [
    ...(surfaceTarget ? (['surface'] as const) : []),
    ...(sessionId ? (['chat', 'timed'] as const) : []),
    'chats',
    'app',
  ]
  const activeScopeMatch = availableScopes.find((s) => Boolean(backdropForScope(s)))
  const defaultScope: BackdropScope =
    initialScope && availableScopes.includes(initialScope)
      ? initialScope
      : surfaceTarget
        ? 'surface'
        : activeScopeMatch ?? (sessionId ? 'chat' : 'app')

  const initialValue = backdropForScope(defaultScope)
  const [scope, setScope] = useState<BackdropScope>(defaultScope)
  const [colors, setColors] = useState<string[]>(() => initialValue?.colors ?? [])
  const [image, setImage] = useState<string | null>(() => initialValue?.image ?? null)
  const [slideshow, setSlideshow] = useState<string | null>(() => initialValue?.slideshow ?? null)
  const [effects, setEffects] = useState<VisualEffectInstance[]>(() =>
    initialValue
      ? resolveActiveEffects({
          weather: initialValue.weather,
          moodPreset: initialValue.moodPreset,
          moodStrength: initialValue.moodStrength,
          effects: initialValue.effects
        })
      : []
  )
  const [camera, setCamera] = useState<StageCamera | undefined>(() => initialValue?.camera)
  const [audio, setAudio] = useState<StageAudioPatch | undefined>(() => initialValue?.audio)
  const slideshows = useSlideshows()
  const [dim, setDim] = useState<number>(() => initialValue?.dim ?? BACKDROP_DIM)
  const [minutes, setMinutes] = useState(10)

  const syncScope = (nextScope: BackdropScope) => {
    const cur = backdropForScope(nextScope)
    setScope(nextScope)
    setColors(cur?.colors ?? [])
    setImage(cur?.image ?? null)
    setSlideshow(cur?.slideshow ?? null)
    setEffects(
      cur
        ? resolveActiveEffects({
            weather: cur.weather,
            moodPreset: cur.moodPreset,
            moodStrength: cur.moodStrength,
            effects: cur.effects
          })
        : []
    )
    setCamera(cur?.camera)
    setAudio(cur?.audio)
    setDim(cur?.dim ?? BACKDROP_DIM)
  }

  const currentSaved = backdropForScope(scope)
  const hasAnyActive = availableScopes.some((s) => Boolean(backdropForScope(s)))
  const activeCamera = camera && !isDefaultStageCamera(camera) ? camera : undefined
  const activeAudio = hasStageAudioPatch(audio) ? audio : undefined
  const backdrop: Backdrop | null =
    colors.length || image || slideshow || effects.length || activeCamera || activeAudio
      ? {
          colors,
          image,
          slideshow,
          dim,
          ...(effects.length ? { effects } : {}),
          ...(activeCamera ? { camera: activeCamera } : {}),
          ...(activeAudio ? { audio: activeAudio } : {})
        }
      : null
  const toggleColor = (c: string) => setColors(colors.includes(c) ? colors.filter((x) => x !== c) : [...colors, c].slice(-4))

  const apply = async (value: Backdrop | null) => {
    try {
      await setBackdrop(scope, value, sessionId, minutes, surfaceTarget)
      onClose()
    } catch (err) {
      toast.error('Could not change the background', errorText(err))
    }
  }

  const resetAll = async () => {
    try {
      await clearAllBackdrops(sessionId, surfaceTarget)
      onClose()
    } catch (err) {
      toast.error('Could not reset backgrounds', errorText(err))
    }
  }

  return (
    <Modal
      open
      title="Background"
      onClose={onClose}
      footer={
        <>
          {hasAnyActive && (
            <Button variant="ghost" onClick={() => void resetAll()} title="Clear all chat, app, timed, and surface backgrounds back to default">
              Reset all
            </Button>
          )}
          <Button variant="ghost" onClick={() => void apply(null)}>
            Clear
          </Button>
          <Button variant="primary" disabled={!backdrop && !currentSaved} onClick={() => void apply(backdrop)}>
            Apply
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ShellTabs<BackdropScope>
          value={scope}
          onChange={syncScope}
          options={availableScopes.map((value) => {
            const baseLabel = value === 'surface' && surfaceTarget?.label ? `Surface: ${surfaceTarget.label}` : BACKDROP_SCOPES[value]
            return {
              value,
              label: backdropForScope(value) ? `${baseLabel} •` : baseLabel,
            }
          })}
        />
        {scope === 'surface' && <div className="text-[12px] text-dim">Saved to this SurfaceTop in tabletop view. If a picture or slideshow is later deleted from Data, this surface clears it and returns to normal.</div>}
        {scope === 'chats' && <div className="text-[12px] text-dim">Fills the chat window in every chat, over the app background. An agent's own background, or one set for a single chat, shows instead.</div>}
        {scope === 'timed' && (
          <label className="flex items-center gap-3 text-[12.5px] text-dim">
            Minutes
            <Slider value={minutes} onChange={setMinutes} min={1} max={120} />
            <span className="w-8 font-ui text-ink">{minutes}</span>
          </label>
        )}
        <div>
          <div className="mb-1.5 font-label text-[10.5px] caps-14 text-accent-soft">Colours (pick up to 4 for a gradient)</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((c) => (
              <button key={c} onClick={() => toggleColor(c)} className={cn('h-7 w-7 border', colors.includes(c) ? 'border-accent' : 'border-line/50')} style={{ background: c }} />
            ))}
            <input type="color" className="h-7 w-9 cursor-pointer border border-line/50 bg-transparent" onChange={(e) => toggleColor(e.target.value)} />
            {colors.length > 0 && <div className="ml-2 h-7 w-24 border border-line/50" style={{ background: linearFill(colors) }} />}
          </div>
        </div>
        <div>
          <div className="mb-1.5 font-label text-[10.5px] caps-14 text-accent-soft">Picture from Data</div>
          {images.length ? (
            <PictureGrid ids={images} min="4.5rem" isOn={(id) => id === image} onPick={(id) => setImage(image === id ? null : id)} className="max-h-48 overflow-y-auto pr-1" />
          ) : (
            <div className="text-[12px] text-faint">No pictures in Data yet.</div>
          )}
        </div>
        <div>
          <div className="mb-1.5 font-label text-[10.5px] caps-14 text-accent-soft">Slideshow</div>
          {slideshows.length ? (
            <Select value={slideshow ?? ''} options={[{ value: '', label: 'None' }, ...slideshows.map((s) => ({ value: s.id, label: showName(s.title) }))]} onChange={(v) => setSlideshow(v || null)} className="w-64" />
          ) : (
            <div className="text-[12px] text-faint">No slideshows yet. Make one in Data.</div>
          )}
        </div>
        <div className="flex flex-col gap-2.5 border-t border-line/40 pt-3">
          <div className="font-label text-[10.5px] caps-14 text-accent-soft">Visual Effects Stack</div>
          <VisualEffectsPicker
            effects={effects}
            compact
            onChange={setEffects}
            onPreviewImpact={(inst) => triggerStageEffect(inst, 'chat')}
          />
        </div>
        <div className="flex flex-col gap-2.5 border-t border-line/40 pt-3">
          <div className="font-label text-[10.5px] caps-14 text-accent-soft">Camera &amp; Motion</div>
          <CameraDirectorPanel value={camera} backdropImage={image} compact onChange={setCamera} />
        </div>
        <div className="flex flex-col gap-2.5 border-t border-line/40 pt-3">
          <div className="font-label text-[10.5px] caps-14 text-accent-soft">Soundscape Audio</div>
          <AudioCuePanel value={audio} onChange={setAudio} showSfx={false} />
        </div>
        <label className="flex items-center gap-3 text-[12.5px] text-dim">
          Darken
          <Slider value={Math.round(dim * 100)} onChange={(v) => setDim(v / 100)} min={0} max={90} />
          <span className="w-8 font-ui text-ink">{Math.round(dim * 100)}%</span>
        </label>
      </div>
    </Modal>
  )
}

export function BackdropButton({
  sessionId,
  surfaceTarget,
  initialScope,
  trigger,
}: {
  sessionId: string | null
  surfaceTarget?: SurfaceBackdropTarget | null
  initialScope?: BackdropScope
  trigger?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button title="Background" onClick={() => setOpen(true)} className={trigger ? 'flex' : 'flex h-7 w-7 items-center justify-center border border-line/60 text-dim hover:text-ink'}>
        {trigger ?? <ImageIcon className="h-4 w-4" />}
      </button>
      {open && <BackdropPicker sessionId={sessionId} surfaceTarget={surfaceTarget} initialScope={initialScope} onClose={() => setOpen(false)} />}
    </>
  )
}
