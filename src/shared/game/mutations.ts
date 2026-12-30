import type { ComponentDef } from './core/registry'
import type { ZoneMoodPreset } from './components/zone/ZoneAtmosphere'
import type { FactionAuthorityPower } from './components/FactionAuthority'
import { cleanVisualEffects, type VisualEffectInstance } from '../visualEffects/types'

export type WorldMutation =
  | { kind: 'set_flag'; flag: string; value: string | number | boolean }
  | { kind: 'clear_flag'; flag: string }
  | { kind: 'move_npc'; npcId: string; placeKey: string; mapId?: string }
  | { kind: 'set_npc_dead'; npcId: string; dead: boolean }
  | { kind: 'set_object_flag'; mapId: string; objectId: string; flag: string; value: string | number | boolean }
  | { kind: 'toggle_map_layer'; mapId: string; layerId: string; visible: boolean; collision?: string }
  | { kind: 'update_place'; placeKey: string; now?: string; looks?: string; image?: string; comps?: ComponentDef[] }
  | { kind: 'update_region'; regionKey: string; summary?: string; comps?: ComponentDef[] }
  | { kind: 'shift_faction'; factionId: string; powerDelta?: number; targetFactionId?: string; stance?: 'allied' | 'friendly' | 'neutral' | 'unfriendly' | 'hostile' }
  | { kind: 'grant_faction_authority'; factionId: string; title: string; rank: string; powers?: FactionAuthorityPower[]; actorSheet?: string }
  | { kind: 'revoke_faction_authority'; factionId: string; actorSheet?: string }
  | {
      kind: 'set_atmosphere'
      /** The map whose own weather this is; left out, the World's. */
      mapId?: string
      /** One map layer of that map, for a map inside a map. */
      mapLayer?: string
      /** Takes the map's own weather away instead, so it has the World's again. */
      followWorld?: boolean
      weather: string
      moodPreset?: ZoneMoodPreset
      moodStrength?: number
      ambientTrack?: string
      effects?: VisualEffectInstance[]
      effectsMode?: 'replace' | 'merge' | 'clear'
      note?: string
    }
  | { kind: 'grant_item'; itemId: string; quantity?: number; gold?: number }
  | { kind: 'award_xp'; amount: number; reason?: string }
  | { kind: 'activate_event'; eventId: string }

export const WORLD_MUTATION_KINDS: readonly WorldMutation['kind'][] = [
  'set_flag',
  'clear_flag',
  'move_npc',
  'set_npc_dead',
  'set_object_flag',
  'toggle_map_layer',
  'update_place',
  'update_region',
  'shift_faction',
  'grant_faction_authority',
  'revoke_faction_authority',
  'set_atmosphere',
  'grant_item',
  'award_xp',
  'activate_event'
]

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function cleanWorldMutation(raw: unknown): WorldMutation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const kind = str(v.kind) as WorldMutation['kind']
  if (!WORLD_MUTATION_KINDS.includes(kind)) return null

  if (kind === 'set_flag') {
    const flag = str(v.flag)
    if (!flag) return null
    const val = typeof v.value === 'string' || typeof v.value === 'number' || typeof v.value === 'boolean' ? v.value : true
    return { kind, flag, value: val }
  }
  if (kind === 'clear_flag') {
    const flag = str(v.flag)
    return flag ? { kind, flag } : null
  }
  if (kind === 'move_npc') {
    const npcId = str(v.npcId)
    const placeKey = str(v.placeKey)
    if (!npcId || !placeKey) return null
    return { kind, npcId, placeKey, ...(str(v.mapId) ? { mapId: str(v.mapId) } : {}) }
  }
  if (kind === 'set_npc_dead') {
    const npcId = str(v.npcId)
    return npcId ? { kind, npcId, dead: v.dead !== false } : null
  }
  if (kind === 'set_object_flag') {
    const mapId = str(v.mapId)
    const objectId = str(v.objectId)
    const flag = str(v.flag)
    if (!mapId || !objectId || !flag) return null
    const val = typeof v.value === 'string' || typeof v.value === 'number' || typeof v.value === 'boolean' ? v.value : true
    return { kind, mapId, objectId, flag, value: val }
  }
  if (kind === 'toggle_map_layer') {
    const mapId = str(v.mapId)
    const layerId = str(v.layerId)
    if (!mapId || !layerId) return null
    return { kind, mapId, layerId, visible: v.visible !== false, ...(typeof v.collision === 'string' ? { collision: v.collision.trim() } : {}) }
  }
  if (kind === 'update_place') {
    const placeKey = str(v.placeKey)
    if (!placeKey) return null
    return {
      kind,
      placeKey,
      ...(typeof v.now === 'string' ? { now: v.now } : {}),
      ...(typeof v.looks === 'string' ? { looks: v.looks } : {}),
      ...(typeof v.image === 'string' ? { image: v.image } : {}),
      ...(Array.isArray(v.comps) ? { comps: v.comps as ComponentDef[] } : {})
    }
  }
  if (kind === 'update_region') {
    const regionKey = str(v.regionKey)
    if (!regionKey) return null
    return {
      kind,
      regionKey,
      ...(typeof v.summary === 'string' ? { summary: v.summary } : {}),
      ...(Array.isArray(v.comps) ? { comps: v.comps as ComponentDef[] } : {})
    }
  }
  if (kind === 'shift_faction') {
    const factionId = str(v.factionId)
    if (!factionId) return null
    const st = str(v.stance)
    const stance =
      st === 'allied' || st === 'friendly' || st === 'neutral' || st === 'unfriendly' || st === 'hostile'
        ? st
        : undefined
    return {
      kind,
      factionId,
      ...(typeof v.powerDelta === 'number' && Number.isFinite(v.powerDelta) ? { powerDelta: v.powerDelta } : {}),
      ...(str(v.targetFactionId) ? { targetFactionId: str(v.targetFactionId) } : {}),
      ...(stance ? { stance } : {})
    }
  }
  if (kind === 'grant_faction_authority') {
    const factionId = str(v.factionId)
    if (!factionId) return null
    const rank = str(v.rank).trim()
    const powers = Array.isArray(v.powers)
      ? v.powers.map(str).filter((p): p is FactionAuthorityPower =>
          p === 'decrees' || p === 'garrisons' || p === 'training' || p === 'diplomacy' || p === 'projects'
        )
      : undefined
    return {
      kind,
      factionId,
      title: str(v.title),
      rank,
      ...(powers?.length ? { powers } : {}),
      ...(str(v.actorSheet) ? { actorSheet: str(v.actorSheet) } : {})
    }
  }
  if (kind === 'revoke_faction_authority') {
    const factionId = str(v.factionId)
    if (!factionId) return null
    return { kind, factionId, ...(str(v.actorSheet) ? { actorSheet: str(v.actorSheet) } : {}) }
  }
  if (kind === 'set_atmosphere') {
    const weather = str(v.weather) || 'clear'
    const effects = cleanVisualEffects(v.effects)
    const effectsMode =
      v.effectsMode === 'replace' || v.effectsMode === 'merge' || v.effectsMode === 'clear'
        ? v.effectsMode
        : undefined
    const mapId = str(v.mapId)
    return {
      kind,
      ...(mapId ? { mapId, ...(str(v.mapLayer) ? { mapLayer: str(v.mapLayer) } : {}), ...(v.followWorld === true ? { followWorld: true } : {}) } : {}),
      weather,
      ...(str(v.moodPreset) ? { moodPreset: str(v.moodPreset) as ZoneMoodPreset } : {}),
      ...(typeof v.moodStrength === 'number' && Number.isFinite(v.moodStrength) ? { moodStrength: v.moodStrength } : {}),
      ...(str(v.ambientTrack) ? { ambientTrack: str(v.ambientTrack) } : {}),
      ...(effects.length ? { effects } : {}),
      ...(effectsMode ? { effectsMode } : {}),
      ...(str(v.note) ? { note: str(v.note) } : {})
    }
  }
  if (kind === 'grant_item') {
    const itemId = str(v.itemId)
    const gold = typeof v.gold === 'number' && Number.isFinite(v.gold) ? Math.round(v.gold) : undefined
    if (!itemId && !gold) return null
    return {
      kind,
      itemId,
      ...(typeof v.quantity === 'number' && Number.isFinite(v.quantity) ? { quantity: Math.max(1, Math.round(v.quantity)) } : {}),
      ...(gold ? { gold } : {})
    }
  }
  if (kind === 'award_xp') {
    const amount = typeof v.amount === 'number' && Number.isFinite(v.amount) ? Math.max(1, Math.round(v.amount)) : 0
    if (!amount) return null
    return { kind, amount, ...(str(v.reason) ? { reason: str(v.reason) } : {}) }
  }
  if (kind === 'activate_event') {
    const eventId = str(v.eventId)
    return eventId ? { kind, eventId } : null
  }
  return null
}

export function cleanWorldMutations(raw: unknown): WorldMutation[] {
  if (!Array.isArray(raw)) return []
  return raw.map(cleanWorldMutation).filter((m): m is WorldMutation => m !== null)
}

export function describeMutation(m: WorldMutation): string {
  if (m.kind === 'set_flag') return `Set flag "${m.flag}" = ${String(m.value)}`
  if (m.kind === 'clear_flag') return `Clear flag "${m.flag}"`
  if (m.kind === 'move_npc') return `Move ${m.npcId} → ${m.placeKey}`
  if (m.kind === 'set_npc_dead') return `${m.dead ? 'Mark fallen' : 'Revive'} ${m.npcId}`
  if (m.kind === 'set_object_flag') return `Object ${m.objectId}: ${m.flag} = ${String(m.value)}`
  if (m.kind === 'toggle_map_layer') return `Layer ${m.layerId}: ${m.visible ? 'show' : 'hide'}`
  if (m.kind === 'update_place') return `Update place ${m.placeKey}`
  if (m.kind === 'update_region') return `Update region ${m.regionKey}`
  if (m.kind === 'shift_faction') return `Faction ${m.factionId}${m.stance ? ` → ${m.stance}` : ''}${m.powerDelta ? ` (${m.powerDelta > 0 ? '+' : ''}${m.powerDelta})` : ''}`
  if (m.kind === 'grant_faction_authority') return `Grant ${m.title} (${m.rank}) in ${m.factionId}`
  if (m.kind === 'revoke_faction_authority') return `Revoke authority in ${m.factionId}`
  if (m.kind === 'set_atmosphere') {
    const where = m.mapId ? ` on ${m.mapId}${m.mapLayer ? ` › ${m.mapLayer}` : ''}` : ''
    return `Atmosphere${where}: ${m.followWorld ? "the World's" : `${m.weather}${m.moodPreset ? ` (${m.moodPreset})` : ''}`}`
  }
  if (m.kind === 'grant_item') return m.itemId ? `Grant ${m.quantity ?? 1}× ${m.itemId}` : `Grant ${m.gold ?? 0} GP`
  if (m.kind === 'award_xp') return `Award ${m.amount} XP`
  return `Activate event ${m.eventId}`
}
