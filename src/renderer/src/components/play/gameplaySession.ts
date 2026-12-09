import type { SessionMeta } from '@shared/types'
import { isGameplayScene } from '@shared/almanac'
import { worldLink } from '@shared/text'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useAgents } from '../../store/agents'
import { useSessions } from '../../store/sessions'
import { toast } from '../../store/toasts'
import { useGameplaySettings } from './settings/gameplaySettingsStore'

export const DEFAULT_PLAY_DM_PRESET_ID = 'game_master'

export interface EnsurePlayDmOptions {
  worldId: string
  worldName?: string | null
  saveId?: string | null
  saveName?: string | null
  mapId?: string | null
  placeKey?: string | null
  playerSheet?: string | null
  agentId?: string | null
  presetId?: string | null
}

export interface StartGameplayOptions extends EnsurePlayDmOptions {
  placeName?: string | null
  playerName?: string | null
  /** Send an opening narration prompt immediately after binding. */
  sendOpening?: boolean
}

const inFlightEnsure = new Map<string, Promise<SessionMeta>>()

/**
 * Finds the isolated Play DM session bound to a specific world + save.
 * When `saveId` is provided, matches that save strictly first (falling back only to legacy unbound-save sessions for the same world),
 * so branching or copying saves never cross-contaminates another save's DM history.
 */
export function findGameplaySession(
  list: SessionMeta[],
  worldId: string | null | undefined,
  saveId?: string | null
): SessionMeta | null {
  if (!worldId) return null
  const forWorld = list.filter((s) => isGameplayScene(s.scene) && s.scene?.worldId === worldId)
  if (saveId) {
    const exact = forWorld.find((s) => s.scene?.saveId === saveId)
    if (exact) return exact
    return forWorld.find((s) => !s.scene?.saveId) ?? null
  }
  return forWorld[0] ?? null
}

/** Resolves the Play DM agent id: explicit override -> preferred Play DM setting -> built-in `game_master` preset -> fallback agent. */
export async function resolvePlayDmAgentId(opts?: { agentId?: string | null; presetId?: string | null }): Promise<string> {
  const agents = useAgents.getState().list
  if (opts?.presetId) {
    const ensured = await engine('agents.ensurePreset', { id: opts.presetId })
    return ensured.id
  }
  const explicit = opts?.agentId?.trim() || ''
  if (explicit && agents.some((a) => a.id === explicit)) return explicit

  const preferred = useGameplaySettings.getState().settings.preferredDmAgentId?.trim() || ''
  if (preferred && agents.some((a) => a.id === preferred)) return preferred

  const existingDefault = agents.find((a) => a.id === DEFAULT_PLAY_DM_PRESET_ID)
  if (existingDefault) return existingDefault.id

  try {
    const ensured = await engine('agents.ensurePreset', { id: DEFAULT_PLAY_DM_PRESET_ID })
    return ensured.id
  } catch {
    if (agents[0]) return agents[0].id
    throw new Error('No Play DM agent is available. Create an agent first.')
  }
}

/**
 * Silently ensures an isolated, save-scoped Play DM session exists and is loaded.
 * Never opens Chat View, never sends an unsolicited prompt, and deduplicates concurrent calls per world/save.
 */
export async function ensurePlayDmSession(opts: EnsurePlayDmOptions): Promise<SessionMeta> {
  const key = `${opts.worldId}:${opts.saveId ?? ''}`
  const existing = findGameplaySession(useSessions.getState().list, opts.worldId, opts.saveId)
  if (existing) {
    await useSessions.getState().load(existing.id)
    return existing
  }

  const pending = inFlightEnsure.get(key)
  if (pending) return pending

  const run = (async () => {
    const resolvedAgentId = await resolvePlayDmAgentId({ agentId: opts.agentId, presetId: opts.presetId })
    const worldLabel = opts.worldName?.trim() || opts.worldId
    const saveSuffix = opts.saveName?.trim() ? ` · ${opts.saveName.trim()}` : ''
    const title = `${worldLabel}${saveSuffix} · Play DM`

    let meta: SessionMeta
    try {
      meta = await engine('sessions.bindGameplay', {
        agentId: resolvedAgentId,
        worldId: opts.worldId,
        saveId: opts.saveId ?? null,
        mapId: opts.mapId ?? null,
        placeKey: opts.placeKey ?? null,
        playerSheet: opts.playerSheet ?? null,
        title
      })
    } catch {
      // Retry without playerSheet in case the sheet has not yet been placed onto a map in this world
      meta = await engine('sessions.bindGameplay', {
        agentId: resolvedAgentId,
        worldId: opts.worldId,
        saveId: opts.saveId ?? null,
        mapId: opts.mapId ?? null,
        placeKey: opts.placeKey ?? null,
        playerSheet: null,
        title
      })
    }

    await useSessions.getState().load(meta.id)
    return meta
  })()

  inFlightEnsure.set(key, run)
  try {
    return await run
  } finally {
    inFlightEnsure.delete(key)
  }
}

/** Ensures the save's Play DM session and optionally triggers an opening scene narration prompt. */
export async function startGameplaySession(opts: StartGameplayOptions): Promise<SessionMeta> {
  const meta = await ensurePlayDmSession(opts)
  if (opts.sendOpening === false) return meta

  const where = opts.placeKey
    ? opts.placeName
      ? `${opts.placeName} (${worldLink(opts.worldId, 'place', opts.placeKey)})`
      : worldLink(opts.worldId, 'place', opts.placeKey)
    : null
  const who = opts.playerSheet
    ? `${opts.playerName ?? opts.playerSheet} (@sheet:${opts.playerSheet})`
    : opts.playerName ?? null

  const kickOff = [
    `Begin the scene${where ? ` at ${where}` : ''}.`,
    ...(who ? [`The player is ${who}.`] : []),
    'Describe what they perceive right here and wait for their action.'
  ].join(' ')

  void engine('sessions.send', { id: meta.id, text: kickOff }).catch(failed('Could not send opening scene prompt'))
  return meta
}

/** Switches which agent acts as the Play DM for this save (and remembers it as the preferred Play DM). */
export async function switchPlayDmAgent(opts: EnsurePlayDmOptions & { agentId: string }): Promise<SessionMeta> {
  const existing = findGameplaySession(useSessions.getState().list, opts.worldId, opts.saveId)
  useGameplaySettings.getState().update({ preferredDmAgentId: opts.agentId })
  const meta = await engine('sessions.bindGameplay', {
    ...(existing ? { sessionId: existing.id } : {}),
    agentId: opts.agentId,
    worldId: opts.worldId,
    saveId: opts.saveId ?? null,
    mapId: opts.mapId ?? null,
    placeKey: opts.placeKey ?? null,
    playerSheet: opts.playerSheet ?? null,
    title: existing?.title ?? `${opts.worldName?.trim() || opts.worldId} · Play DM`
  })
  if (existing && existing.agentId !== opts.agentId) {
    // Re-create a fresh bound session under the newly chosen agent so the runtime uses the new agent profile cleanly
    const fresh = await engine('sessions.bindGameplay', {
      agentId: opts.agentId,
      worldId: opts.worldId,
      saveId: opts.saveId ?? null,
      mapId: opts.mapId ?? null,
      placeKey: opts.placeKey ?? null,
      playerSheet: opts.playerSheet ?? null,
      title: `${opts.worldName?.trim() || opts.worldId}${opts.saveName?.trim() ? ` · ${opts.saveName.trim()}` : ''} · Play DM`
    })
    await useSessions.getState().load(fresh.id)
    return fresh
  }
  await useSessions.getState().load(meta.id)
  return meta
}

/** Detaches a Gameplay session from its world/scene binding. */
export async function detachGameplaySession(sessionId: string): Promise<SessionMeta> {
  const updated = await engine('sessions.detachGameplay', { id: sessionId })
  toast.info('Detached from World', `"${updated.title}" is now a standalone session.`)
  return updated
}

/** Zero-compaction rollover: spawns a fresh Play DM session with live world state + verbatim last user/agent exchange only. */
export async function rolloverGameplaySession(sessionId: string): Promise<SessionMeta> {
  const next = await engine('sessions.rolloverGameplay', { id: sessionId })
  await useSessions.getState().load(next.id)
  toast.success('Fresh Play DM Session', `Continuing in "${next.title}" (last exchange preserved)`)
  return next
}
