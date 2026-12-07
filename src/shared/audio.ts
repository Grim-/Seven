export type AudioChannelAction = 'keep' | 'play' | 'stop'

export interface AudioChannelCue {
  action: AudioChannelAction
  trackId?: string
  /** Relative channel volume multiplier (0..1, default 1). */
  volume?: number
  /** Crossfade duration in ms (0 = instant cut, default 900). */
  fadeMs?: number
}

export interface SfxCue {
  trackId: string
  /** Relative SFX volume multiplier (0..1, default 1). */
  volume?: number
  /** Optional delay before triggering in ms (0..10000). */
  delayMs?: number
}

export interface StageAudioPatch {
  music?: AudioChannelCue
  ambience?: AudioChannelCue
  sfx?: SfxCue[]
}

const VALID_ACTIONS = new Set<string>(['keep', 'play', 'stop'])
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const round2 = (n: number): number => Math.round(n * 100) / 100

export function cleanAudioChannelCue(raw: unknown): AudioChannelCue | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const actionRaw = typeof v.action === 'string' ? v.action.trim().toLowerCase() : ''
  const action: AudioChannelAction = VALID_ACTIONS.has(actionRaw)
    ? (actionRaw as AudioChannelAction)
    : 'keep'
  const trackId = typeof v.trackId === 'string' && v.trackId.trim() ? v.trackId.trim() : undefined
  const volume =
    typeof v.volume === 'number' && Number.isFinite(v.volume) ? round2(clamp(v.volume, 0, 1)) : undefined
  const fadeMs =
    typeof v.fadeMs === 'number' && Number.isFinite(v.fadeMs) ? Math.round(clamp(v.fadeMs, 0, 10000)) : undefined
  if (action === 'keep' && !trackId) return undefined
  if (action === 'play' && !trackId) return undefined
  return {
    action,
    ...(action === 'play' && trackId ? { trackId } : {}),
    ...(volume !== undefined ? { volume } : {}),
    ...(fadeMs !== undefined ? { fadeMs } : {})
  }
}

export function cleanSfxCues(raw: unknown): SfxCue[] {
  if (!Array.isArray(raw)) return []
  const out: SfxCue[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const v = item as Record<string, unknown>
    const trackId = typeof v.trackId === 'string' && v.trackId.trim() ? v.trackId.trim() : ''
    if (!trackId) continue
    const volume =
      typeof v.volume === 'number' && Number.isFinite(v.volume) ? round2(clamp(v.volume, 0, 1)) : undefined
    const delayMs =
      typeof v.delayMs === 'number' && Number.isFinite(v.delayMs)
        ? Math.round(clamp(v.delayMs, 0, 10000))
        : undefined
    out.push({
      trackId,
      ...(volume !== undefined ? { volume } : {}),
      ...(delayMs !== undefined && delayMs > 0 ? { delayMs } : {})
    })
  }
  return out
}

export function cleanStageAudioPatch(raw: unknown): StageAudioPatch | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const music = cleanAudioChannelCue(v.music)
  const ambience = cleanAudioChannelCue(v.ambience)
  const sfx = cleanSfxCues(v.sfx)
  if (!music && !ambience && !sfx.length) return undefined
  return {
    ...(music ? { music } : {}),
    ...(ambience ? { ambience } : {}),
    ...(sfx.length ? { sfx } : {})
  }
}

export function hasStageAudioPatch(patch?: StageAudioPatch | null): boolean {
  if (!patch) return false
  return Boolean(
    (patch.music && patch.music.action !== 'keep') ||
      (patch.ambience && patch.ambience.action !== 'keep') ||
      (patch.sfx && patch.sfx.length > 0)
  )
}

/**
 * Bridges legacy single-track `ambientTrack` / `audioAction` fields into a unified
 * 3-channel `StageAudioPatch` while prioritizing explicit `audio` configuration.
 */
export function resolveLegacyAudioPatch(
  audio?: StageAudioPatch | null,
  legacyTrack?: string | null,
  legacyAction?: 'play' | 'stop'
): StageAudioPatch | undefined {
  if (hasStageAudioPatch(audio)) return audio ?? undefined
  const track = legacyTrack?.trim() || ''
  if (legacyAction === 'stop') {
    return { music: { action: 'stop' } }
  }
  if (track) {
    return { music: { action: 'play', trackId: track } }
  }
  return undefined
}
