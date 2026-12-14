import path from 'node:path'
import { EventEmitter } from 'node:events'
import {
  cleanWorldPulseConfig,
  cleanWorldPulseState,
  DEFAULT_WORLD_PULSE_CONFIG,
  WORLD_PULSE_MAX_RETAINED_BEATS,
  type WorldBeat,
  type WorldBeatCategory,
  type WorldBeatInput,
  type WorldPulseConfig
} from '@shared/game/worldPulse'
import type { Settings } from '@shared/types'
import { dataRoot } from '../util/paths'
import { readJson } from '../util/fs'
import { saves } from './saves'
import { worlds } from './store'

export interface WorldBeatQuery {
  placeKey?: string
  actorId?: string
  originKind?: WorldBeat['origin']['kind']
  category?: WorldBeatCategory
  sinceSeq?: number
  limit?: number
}

/**
 * First-class `WorldPulse` event bus.
 * Listeners (e.g. optional `notifyDmImmediately` handlers) subscribe to `'beat'`
 * to react to high-priority Beats without faking user chat messages.
 */
export const worldPulseEvents = new EventEmitter()

/**
 * Resolves the effective `WorldPulseConfig` for a World (or standalone chat):
 * Global Settings default (`settings.json` → `worldPulse`) + optional per-World override (`world.pulseConfig`).
 */
export function resolveWorldPulseConfig(worldId?: string | null): WorldPulseConfig {
  const settingsRaw = readJson<Partial<Settings>>(path.join(dataRoot, 'settings.json'), {})
  const globalCfg = cleanWorldPulseConfig(settingsRaw.worldPulse)
  if (!worldId) return globalCfg
  try {
    const meta = worlds.meta(worldId)
    if (meta?.pulseConfig) {
      return cleanWorldPulseConfig({ ...globalCfg, ...meta.pulseConfig })
    }
  } catch {
    // World metadata may not exist yet for ad-hoc or deleted world IDs; fall back to global config.
  }
  return globalCfg
}

/**
 * Records a new `WorldBeat` onto a Save's `WorldPulse`.
 * Automatically assigns the next monotonic `seq`, fills `worldTime` from the Save's clock,
 * enforces bounded retention (`WORLD_PULSE_MAX_RETAINED_BEATS`), and emits `'beat'`.
 */
export function recordWorldBeat(saveId: string, input: WorldBeatInput): WorldBeat | null {
  const existing = saves.read(saveId)
  if (!existing) return null
  const summary = input.summary.trim()
  if (!summary) return null

  let recorded: WorldBeat | null = null
  saves.change(saveId, (s) => {
    const pulse = cleanWorldPulseState(s.pulse)
    const beat: WorldBeat = {
      seq: pulse.nextSeq,
      at: Date.now(),
      worldTime: typeof input.worldTime === 'number' ? Math.max(0, Math.floor(input.worldTime)) : s.clock.time,
      ...(input.placeKey?.trim() ? { placeKey: input.placeKey.trim() } : {}),
      ...(input.regionKey?.trim() ? { regionKey: input.regionKey.trim() } : {}),
      ...(input.mapId?.trim() ? { mapId: input.mapId.trim() } : {}),
      category: input.category,
      actor: {
        kind: input.actor.kind,
        id: input.actor.id || 'world',
        name: input.actor.name || 'World'
      },
      origin: input.origin,
      summary,
      ...(input.details && Object.keys(input.details).length > 0 ? { details: input.details } : {}),
      ...(input.notifyDm === true ? { notifyDm: true } : {})
    }
    recorded = beat
    const beats = [...pulse.beats, beat].slice(-WORLD_PULSE_MAX_RETAINED_BEATS)
    return {
      ...s,
      pulse: {
        nextSeq: pulse.nextSeq + 1,
        beats
      }
    }
  })

  if (recorded) {
    worldPulseEvents.emit('beat', { saveId, worldId: existing.world, beat: recorded })
  }
  return recorded
}

/** Returns all unread Beats on a Save's `WorldPulse` strictly after `afterSeq`. */
export function readWorldBeatsSince(
  saveId: string,
  afterSeq = 0
): { beats: WorldBeat[]; latestSeq: number } {
  const save = saves.read(saveId)
  if (!save) return { beats: [], latestSeq: afterSeq }
  const pulse = cleanWorldPulseState(save.pulse)
  const latestSeq = pulse.beats.length > 0 ? pulse.beats[pulse.beats.length - 1].seq : Math.max(0, pulse.nextSeq - 1)
  const beats = pulse.beats.filter((b) => b.seq > afterSeq)
  return { beats, latestSeq }
}

/** Pulls a single `WorldBeat` (with full `details`) by its sequence number. */
export function getWorldBeat(saveId: string, seq: number): WorldBeat | null {
  const save = saves.read(saveId)
  if (!save) return null
  const pulse = cleanWorldPulseState(save.pulse)
  return pulse.beats.find((b) => b.seq === seq) ?? null
}

/** Queries a Save's `WorldPulse` by place, actor, origin, category, or cursor (most recent last). */
export function queryWorldBeats(saveId: string, query: WorldBeatQuery = {}): WorldBeat[] {
  const save = saves.read(saveId)
  if (!save) return []
  const pulse = cleanWorldPulseState(save.pulse)
  const filtered = pulse.beats.filter((b) => {
    if (typeof query.sinceSeq === 'number' && b.seq <= query.sinceSeq) return false
    if (query.placeKey && b.placeKey !== query.placeKey) return false
    if (query.actorId && b.actor.id !== query.actorId) return false
    if (query.originKind && b.origin.kind !== query.originKind) return false
    if (query.category && b.category !== query.category) return false
    return true
  })
  const limit = Math.max(1, Math.min(100, query.limit ?? 20))
  return filtered.slice(-limit)
}

export { DEFAULT_WORLD_PULSE_CONFIG }
