import type { StageAudioPatch } from '@shared/audio'
import type { StageCamera } from '@shared/stageCamera'
import type { Backdrop } from '@shared/types'
import type { VisualEffectInstance } from '@shared/visualEffects'
import { engine } from '../../lib/ipc'
import { useApp } from '../../store/app'
import { useBackdrops } from '../../store/backdrops'
import { setBoardSurfaceBackdrop } from '../chat/tabletopStore'

export type BackdropScope = 'surface' | 'chat' | 'timed' | 'chats' | 'app'

export const BACKDROP_DIM = 0.4

export const BACKDROP_SCOPES: Record<BackdropScope, string> = { surface: 'This surface', chat: 'This chat', timed: 'For a while', chats: 'All chats', app: 'Whole app' }

export interface SurfaceBackdropTarget {
  dashboardId: string
  surfaceId: string
  label?: string
}

export async function setBackdrop(
  scope: BackdropScope,
  backdrop: Backdrop | null,
  sessionId: string | null,
  minutes?: number,
  surfaceTarget?: SurfaceBackdropTarget | null,
): Promise<void> {
  if (scope === 'surface') {
    if (!surfaceTarget) throw new Error('Open a tabletop surface first; this background belongs to it.')
    setBoardSurfaceBackdrop(surfaceTarget.dashboardId, surfaceTarget.surfaceId, backdrop)
    return
  }
  if (scope === 'app') return void (await useApp.getState().updateSettings({ backdrop }))
  if (scope === 'chats') return void (await useApp.getState().updateSettings({ chatBackdrop: backdrop }))
  if (!sessionId) throw new Error('Open a chat first; this chat’s background belongs to it.')
  await engine('backdrop.set', { sessionId, scope, backdrop, minutes })
}

export async function clearAllBackdrops(sessionId: string | null, surfaceTarget?: SurfaceBackdropTarget | null): Promise<void> {
  if (surfaceTarget) setBoardSurfaceBackdrop(surfaceTarget.dashboardId, surfaceTarget.surfaceId, null)
  if (sessionId) {
    await Promise.all([
      engine('backdrop.set', { sessionId, scope: 'timed', backdrop: null }),
      engine('backdrop.set', { sessionId, scope: 'chat', backdrop: null }),
    ])
  }
  await useApp.getState().updateSettings({ backdrop: null, chatBackdrop: null })
}

export interface AtmospherePatch {
  weather?: string | null
  moodPreset?: string | null
  moodStrength?: number
  effects?: VisualEffectInstance[]
  audio?: StageAudioPatch
  camera?: StageCamera
}

function mergeAtmosphereIntoBackdrop(existing: Backdrop | null, patch: AtmospherePatch): Backdrop | null {
  const nextWeather = patch.weather !== undefined ? (patch.weather && patch.weather !== 'clear' ? patch.weather : null) : (existing?.weather ?? null)
  const nextMood = patch.moodPreset !== undefined ? (patch.moodPreset && patch.moodPreset !== 'none' ? patch.moodPreset : null) : (existing?.moodPreset ?? null)
  const nextStrength = patch.moodStrength !== undefined ? patch.moodStrength : existing?.moodStrength
  const nextEffects = patch.effects !== undefined ? patch.effects : (existing?.effects ?? [])
  const nextAudio = patch.audio !== undefined ? patch.audio : existing?.audio
  const nextCamera = patch.camera !== undefined ? patch.camera : existing?.camera

  const colors = existing?.colors ?? []
  const image = existing?.image ?? null
  const slideshow = existing?.slideshow ?? null
  const dim = existing?.dim ?? 0

  return colors.length || image || slideshow || nextWeather || nextMood || nextEffects.length || nextCamera || nextAudio
    ? {
        colors,
        image,
        slideshow,
        dim,
        ...(nextWeather ? { weather: nextWeather } : {}),
        ...(nextMood ? { moodPreset: nextMood } : {}),
        ...(nextStrength !== undefined ? { moodStrength: nextStrength } : {}),
        ...(nextEffects.length ? { effects: nextEffects } : {}),
        ...(nextCamera ? { camera: nextCamera } : {}),
        ...(nextAudio ? { audio: nextAudio } : {})
      }
    : null
}

/**
 * Merges live weather / mood glow atmosphere onto an active chat's backdrop
 * without wiping out any image, slideshow, or gradient colors already set on that chat.
 */
export async function applyChatAtmosphere(sessionId: string, patch: AtmospherePatch): Promise<void> {
  const existing = useBackdrops.getState().chats[sessionId]?.chat ?? (await engine('backdrop.get', { sessionId }).catch(() => null))?.chat ?? null
  const nextBackdrop = mergeAtmosphereIntoBackdrop(existing, patch)
  const updated = await engine('backdrop.set', { sessionId, scope: 'chat', backdrop: nextBackdrop })
  useBackdrops.getState().set(sessionId, updated)
}

/**
 * Merges live weather / mood glow atmosphere onto the All Chats default backdrop
 * (works on New Chat with no session yet and across all chats unless overridden per chat).
 */
export async function applyAllChatsAtmosphere(patch: AtmospherePatch): Promise<void> {
  const existing = useApp.getState().settings?.chatBackdrop ?? null
  const nextBackdrop = mergeAtmosphereIntoBackdrop(existing, patch)
  await useApp.getState().updateSettings({ chatBackdrop: nextBackdrop })
}
