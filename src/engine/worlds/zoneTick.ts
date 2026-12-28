import { mapUseInPlay, type MapSpot, type WorldSpot } from '@shared/maps'
import { presenceOf } from '@shared/game/beings'
import { Buffs, Body, Tags } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { BUFF_TEMPLATES, catalogFrom } from '@shared/game/defs'
import { visitOf } from '@shared/game/crossing/cameFrom'
import type { GameSave } from '@shared/game/save'
import { resolveZoneStack, type ResolvedZoneStack } from '@shared/game/zones'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY } from '@shared/world'
import { gameDefs } from '../../modules/game/store'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { WorldMapsInPlay } from './heldMaps'
import { worlds } from './store'

/**
 * Resolves the active ZoneStack for an actor standing on a world map in `save`.
 */
export function resolveActorZoneStack(
  save: GameSave,
  actorId: string,
  explicitLoc?: Partial<WorldSpot> & { placeKey?: string | null }
): ResolvedZoneStack | null {
  if (!worlds.exists(save.world)) return null
  const maps = new WorldMapsInPlay(save.world)
  const uses = maps.uses
  const regions = worlds.entities(save.world, REGION_TYPE_KEY, false)
  const places = worlds.entities(save.world, PLACE_TYPE_KEY, false)

  const position = presenceOf(save.beings?.[actorId]?.presence)?.spot?.()
  let mapId = explicitLoc?.map ?? position?.map ?? ''
  const layer = explicitLoc?.layer ?? position?.layer
  const at = explicitLoc?.at ?? position?.at
  let spot: MapSpot | null = layer && at ? { layer, at } : null

  if (!mapId || !spot) {
    for (const u of uses) {
      const merged = { ...u.stand, ...(save.stand[u.map] ?? {}) }
      const st = merged[actorId]
      if (st) {
        mapId = u.map
        spot = st
        break
      }
    }
  }

  const current = uses.find(u => u.map === mapId)
  const use = current ? mapUseInPlay(current, save.flags) : null
  if (!use && !explicitLoc?.placeKey) return null
  const visit = visitOf(save, actorId)

  return resolveZoneStack({
    spot,
    use,
    regions,
    places,
    map: current ? maps.lookOf(current) : null,
    placeKey: explicitLoc?.placeKey !== undefined ? explicitLoc.placeKey : visit?.map === mapId ? visit.place : null,
    exterior: root => {
      const source = uses.find(u => u.entrances?.[root])
      return source ? { use: mapUseInPlay(source, save.flags), map: maps.lookOf(source) } : null
    }
  })
}

/**
 * Evaluates all active `zone.aura` ECS components for the given party sheets when
 * in-world time advances from `fromTime` to `toTime`:
 * - `mode: 'apply'` applies the configured catalog Buff once an aura interval boundary is crossed.
 * - `mode: 'cleanse'` removes buffs matching `cleanseTags` (or `buffId`) once an interval boundary is crossed.
 */
export function tickZoneAuras(
  save: GameSave,
  sheets: string[],
  fromTime: number,
  toTime: number
): void {
  if (!(toTime > fromTime) || !sheets.length) return
  const cat = catalogFrom(gameDefs.catalog())
  const elapsedMinutes = (toTime - fromTime) / 60
  if (elapsedMinutes <= 0) return

  for (const rawId of sheets) {
    const resolved = findSheet(rawId, save.world) ?? rawId
    const sheet = getSheet(resolved)
    if (!sheet.game) continue

    const stack = resolveActorZoneStack(save, sheet.id)
    if (!stack || !stack.auras.length) continue

    const ent = GameEntity.fromRecord(sheet.game, cat)
    const health = ent.comp(Body)
    if (health && (health.isDead || health.get() <= 0)) continue

    ent.start()
    let dirty = false
    try {
      const buffs = ent.comp(Buffs)
      if (!buffs) continue

      for (const aura of stack.auras) {
        const intervalSec = Math.max(60, aura.intervalMinutes * 60)
        const crossedTicks = Math.floor(toTime / intervalSec) - Math.floor(fromTime / intervalSec)
        if (crossedTicks <= 0) continue

        if (aura.mode === 'apply' && aura.buffId) {
          const tpl = cat.template(BUFF_TEMPLATES, aura.buffId)
          if (!tpl) continue
          buffs.apply({ ...tpl, type: 'buff', id: aura.buffId }, ent, stack.placeKey ?? stack.regionKey ?? 'zone_aura')
          dirty = true
        } else if (aura.mode === 'cleanse') {
          const tagSet = new Set(aura.cleanseTags.map((t) => t.toLowerCase()))
          const targets = buffs.held.filter((b) => {
            if (aura.buffId && b.id === aura.buffId) return true
            if (tagSet.size === 0) return false
            const bTags = b.comp(Tags)?.tags() ?? []
            return bTags.some((t) => tagSet.has(t.toLowerCase()))
          })
          for (const b of targets) {
            if (buffs.remove(b)) dirty = true
          }
        }
      }

      if (dirty) setGame(sheet.id, ent.toRecord())
    } finally {
      ent.stop()
    }
  }
}
