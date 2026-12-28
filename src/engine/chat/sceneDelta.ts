import { formatAlmanacClock, isGameplayScene, type SessionSceneBinding } from '@shared/almanac'
import { Body, recordHealth } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { renderStandaloneStageCue, renderWorldPulseDigest } from '@shared/game/worldPulse'
import { formatPlaceStageRef, parsePlaceStageRef } from '@shared/stageSet'
import { localPlaceMermaid, placePath, placesIn } from '@shared/maps'
import { resolveZoneStack, summarizeZoneConditions } from '@shared/game/zones'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY } from '@shared/world'
import { actorLink } from '@shared/worldNpcs'
import { worldLink } from '@shared/text'
import { formatRelationshipsMarkdown } from '@shared/relationships'
import { worldEventRumours } from '@shared/game/worldEvents'
import { visitOf } from '@shared/game/crossing/cameFrom'
import { partyMembers, standingIn } from '@shared/game/save'
import { identity } from '../user/identity'
import { sessionPlayerSheet } from '@shared/types'
import { effectCatalog } from '../effects/catalog'
import { findSheet } from '../library/sheets'
import { sheetIn } from '../library/holds'
import { noteFailure } from '../util/report'
import { worlds } from '../worlds/store'
import { WorldMapsInPlay } from '../worlds/heldMaps'
import { saves } from '../worlds/saves'
import { whoIsHere } from '../worlds/presence'
import { worldEvents } from '../worlds/events'
import { readWorldBeatsSince, resolveWorldPulseConfig } from '../worlds/worldPulse'

const ACTOR_REF_RE = /@(?:sheet:([a-z0-9_/-]+)|world:([a-z0-9_-]+\/npc\/[a-z0-9_/-]+))/gi

function extractAddressedNpc(prompt: string, playerSheet: string | null, worldId: string | null): string | null {
  let match: RegExpExecArray | null
  ACTOR_REF_RE.lastIndex = 0
  while ((match = ACTOR_REF_RE.exec(prompt)) !== null) {
    const raw = (match[1] ?? match[2] ?? '').trim()
    const resolved = raw ? (findSheet(raw, worldId) ?? raw) : ''
    if (resolved && resolved !== playerSheet) return resolved
  }
  return null
}

function npcKnowledgeBlock(sheetId: string, campaign: string | null): string {
  try {
    const s = sheetIn(sheetId, campaign)
    const lines: string[] = [`- Active NPC (${s.title || s.id} · ${actorLink(s.id)}):`]
    if (s.faction) lines.push(`  - Faction: ${s.faction}`)
    if (s.story.doing?.trim()) lines.push(`  - Doing: ${s.story.doing.trim()}`)
    if (s.story.goal?.trim()) lines.push(`  - Goal: ${s.story.goal.trim()}`)
    if (s.story.mood?.trim()) lines.push(`  - Mood: ${s.story.mood.trim()}`)
    const cat = s.game ? effectCatalog() : null
    if (s.game && cat) {
      const hp = recordHealth(s.game, cat)
      if (hp) lines.push(`  - Health: ${hp.cur}/${hp.max}${hp.cur <= 0 ? ' (DEAD)' : ''}`)
      const entity = GameEntity.fromRecord(s.game, cat)
      const statsComp = entity.comp(Body)
      if (statsComp) {
        const statSummaries = cat
          .stats()
          .filter((def) => def.domain !== 'resource' && statsComp.value(def.id) !== def.default)
          .slice(0, 8)
          .map((def) => `${def.label} ${Math.round(statsComp.value(def.id) * 100) / 100}/${def.max}`)
        if (statSummaries.length) lines.push(`  - Active stats: ${statSummaries.join('; ')}`)
      }
      entity.stop()
    }
    for (const [k, v] of Object.entries(s.values ?? {})) {
      const val = String(v ?? '').trim()
      if (val && val.length <= 240) lines.push(`  - ${k}: ${val}`)
    }
    if (s.mind?.howItThinks?.trim()) lines.push(`  - Mindset: ${s.mind.howItThinks.trim()}`)
    if (s.mind?.voiceConstraints?.trim()) lines.push(`  - Voice: ${s.mind.voiceConstraints.trim()}`)
    const rels = formatRelationshipsMarkdown(s.relationships ?? [], { pinnedOnly: false })
    if (rels) lines.push(`  - Known relations:\n${rels.split('\n').map((l) => `    ${l}`).join('\n')}`)
    return lines.length > 1 ? lines.join('\n') : ''
  } catch (err) {
    noteFailure(err, 'chat/sceneDelta', `read NPC sheet ${sheetId}`)
    return ''
  }
}

/**
 * Collates a terse, room-scoped `[SCENE UPDATE]` delta for a Gameplay Chat turn
 * without mutating `FrozenInstructions` (preserving KV / prompt-cache prefill).
 * Returns an empty block when nothing in the player's observable scene changed.
 */
export function buildGameplaySceneDelta(
  scene: SessionSceneBinding,
  worldId: string | null,
  prompt: string,
  prevSig: string | null
): { sig: string; block: string } {
  if (!worldId || !worlds.exists(worldId)) return { sig: prevSig ?? '', block: '' }

  const save = (scene.saveId ? saves.read(scene.saveId) : null) ?? saves.current(worldId)
  const playerSheet = sessionPlayerSheet(null, scene, worlds.meta(worldId).player ?? null, identity.get().playerSheet)
  const places = worlds.entities(worldId, PLACE_TYPE_KEY, false)
  const regions = worlds.entities(worldId, REGION_TYPE_KEY, false)
  const inPlay = new WorldMapsInPlay(worldId)
  const uses = inPlay.uses
  const presenceMap = whoIsHere(worldId, uses)

  let currentKey = scene.placeKey ?? ''
  if (playerSheet) {
    for (const [pk, visitors] of Object.entries(presenceMap)) {
      if (visitors.some((v) => v.sheet === playerSheet)) {
        currentKey = pk
        break
      }
    }
  }
  if (!currentKey && scene.where) {
    currentKey = placesIn(scene.where, worldId, places)[0] ?? ''
  }

  // Resolve full Voronoi Region -> Place ECS ZoneStack from live map coordinates
  let activeUse = scene.mapId ? (uses.find((u) => u.map === scene.mapId) ?? null) : null
  let playerSpot = playerSheet && activeUse ? (save?.stand[activeUse.map]?.[playerSheet] ?? activeUse.stand[playerSheet] ?? null) : null
  const standing = !playerSpot && playerSheet ? standingIn(save, uses, playerSheet) : null
  if (standing) {
    activeUse = uses.find((u) => u.map === standing.map) ?? null
    playerSpot = { layer: standing.layer, at: standing.at }
  }
  const zoneStack = resolveZoneStack({
    spot: playerSpot,
    use: activeUse,
    regions,
    places,
    map: activeUse ? inPlay.look(activeUse.map) : null,
    ...(currentKey ? { placeKey: currentKey } : {})
  })
  const zoneConditions = summarizeZoneConditions(zoneStack)

  const visitors = currentKey ? (presenceMap[currentKey] ?? []) : []
  const presentIds = visitors.map((v) => v.sheet).sort().join(',')
  const inBattle = Boolean(save?.battle && save.battle.status === 'active')
  const clockHour = save?.clock?.time !== undefined ? Math.floor(save.clock.time / 3600) : -1
  const npcId = extractAddressedNpc(prompt, playerSheet, worldId)
  const ancestorPlaces = currentKey && places[currentKey] ? placePath(places, currentKey) : []
  const rumours = worldEventRumours(worldEvents.list(worldId), { mapId: scene.mapId ?? null, placeKeys: ancestorPlaces })
  const rumourSig = rumours.map((r) => `${r.eventId}:${r.text.slice(0, 24)}`).join('|')
  const zoneSig = `${zoneStack.regionKey ?? ''}:${zoneConditions.join(';')}`
  const sig = `${currentKey}|${zoneSig}|${presentIds}|${inBattle ? 1 : 0}|${clockHour}|${npcId ?? ''}|${rumourSig}`

  if (prevSig !== null && sig === prevSig) return { sig, block: '' }

  const lines: string[] = ['[SCENE UPDATE]']
  if (zoneStack.regionKey && zoneStack.regionName) {
    lines.push(
      `- Region: ${zoneStack.regionName} (${worldLink(worldId, 'region', zoneStack.regionKey)})${zoneStack.regionSummary ? ` — ${zoneStack.regionSummary}` : ''}`
    )
  }
  if (currentKey && places[currentKey]) {
    const place = places[currentKey]
    const breadcrumb = ancestorPlaces
      .map((k) => String(places[k]?.Name || k))
      .join(' › ')
    lines.push(`- Location: ${breadcrumb} (${worldLink(worldId, 'place', currentKey)})`)
    const looks = typeof place.Looks === 'string' ? place.Looks.trim() : ''
    const now = typeof place.Now === 'string' ? place.Now.trim() : ''
    if (looks) lines.push(`- Looks: ${looks}`)
    if (now) lines.push(`- Now: ${now}`)
    const exits = localPlaceMermaid(places, currentKey)
    if (exits) lines.push(`- Immediate exits:\n\`\`\`mermaid\n${exits}\n\`\`\``)
  }
  if (zoneConditions.length) {
    lines.push(`- Zone conditions: ${zoneConditions.join(' | ')}`)
  }
  if (save?.clock?.time !== undefined) {
    lines.push(`- Clock: ${formatAlmanacClock(save.clock.time)}`)
  }
  if (currentKey) {
    const presentText = visitors.length ? visitors.map((v) => `${v.name} (${actorLink(v.sheet)})`).join(', ') : 'nobody else'
    lines.push(`- Present here: ${presentText}`)
  }
  if (inBattle && save?.battle) {
    lines.push(`- Combat: Active (Round ${save.battle.round})`)
  }
  if (rumours.length) {
    lines.push('- Word going around (rumours & news):')
    for (const r of rumours) {
      lines.push(`  - ${r.headline ? `${r.headline}: ` : ''}${r.text}`)
    }
  }
  if (npcId) {
    const npcBlock = npcKnowledgeBlock(npcId, scene.almanacId || null)
    if (npcBlock) lines.push(npcBlock)
  }

  return {
    sig,
    block: lines.length > 1 ? `\n\n${lines.join('\n')}` : ''
  }
}

export interface WorldPulseTurnDelta {
  block: string
  nextBeatSeq?: number
  stageCueKey?: string
  fromSeq?: number
  toSeq?: number
  omittedCount?: number
}

/**
 * Builds the KV-cache-safe per-turn `WorldPulse` digest (for live World sessions)
 * or optional standalone scene-dressing cue (for standalone chats with a Place Stage).
 * Zero hardcoded prompt prose — all formatting comes from `WorldPulseConfig`.
 */
export function buildWorldPulseTurnDelta(
  scene: SessionSceneBinding | null | undefined,
  worldId: string | null,
  viewerAgentId: string | null,
  prevStageCueKey?: string | null
): WorldPulseTurnDelta {
  if (!scene) return { block: '' }

  // 1. Live World session -> unread WorldPulse Beats since session cursor
  if (isGameplayScene(scene) && worldId && worlds.exists(worldId)) {
    const save = (scene.saveId ? saves.read(scene.saveId) : null) ?? saves.current(worldId)
    if (!save) return { block: '' }
    const config = resolveWorldPulseConfig(worldId)
    const afterSeq = scene.lastBeatSeq ?? 0
    const { beats, latestSeq } = readWorldBeatsSince(save.id, afterSeq)
    if (!beats.length) return { block: '', nextBeatSeq: latestSeq }

    const relevantActors = [
      ...(save.party ?? []),
      ...(scene.playerSheet ? [scene.playerSheet] : []),
      ...(scene.agentSheet ? [scene.agentSheet] : []),
      ...(scene.characters ?? [])
    ]
    const digest = renderWorldPulseDigest(beats, config, {
      viewerAgentId,
      currentPlaceKey: scene.placeKey ?? visitOf(save, scene.playerSheet ?? partyMembers(save)[0])?.place ?? null,
      relevantActors
    })
    if (!digest) return { block: '', nextBeatSeq: latestSeq }
    return {
      block: `\n\n${digest.text}`,
      nextBeatSeq: latestSeq,
      fromSeq: digest.fromSeq,
      toSeq: digest.toSeq,
      omittedCount: digest.omittedCount
    }
  }

  // 2. Standalone chat with Place Stage -> optional single-line scene-dressing cue (once per Place change)
  if (scene.stagePlaceRef) {
    const parsed = parsePlaceStageRef(scene.stagePlaceRef)
    if (!parsed || !worlds.exists(parsed.worldId)) return { block: '' }
    const stageCueKey = `${parsed.worldId}/${parsed.placeKey}`
    if (prevStageCueKey === stageCueKey) return { block: '', stageCueKey }
    const places = worlds.entities(parsed.worldId, PLACE_TYPE_KEY, false)
    const place = places[parsed.placeKey]
    if (!place) return { block: '', stageCueKey }
    const placeName = String(place.Name || parsed.placeKey)
    const worldName = worlds.meta(parsed.worldId).name || parsed.worldId
    const placeRef = formatPlaceStageRef(parsed.worldId, parsed.placeKey)
    const config = resolveWorldPulseConfig(parsed.worldId)
    const cue = renderStandaloneStageCue(placeName, config, {
      worldId: parsed.worldId,
      worldName,
      placeRef
    })
    return {
      block: cue ? `\n\n${cue}` : '',
      stageCueKey
    }
  }

  return { block: '' }
}
