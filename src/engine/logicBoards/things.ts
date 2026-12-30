import { placedKey, placedRefOf, thingRefOf } from '@shared/effects'
import type { LogicThingInfo } from '@shared/extensions/logicBoards/nodes'
import { beingOf } from '@shared/game/beings'
import { healthOf } from '@shared/game/components'
import { GameEntity, type ConditionScope } from '@shared/game/core'
import { mapStateKey } from '@shared/game/interior'
import { writeMapRef } from '@shared/mapGen/mapRef'
import type { Point } from '@shared/shapes'
import type { WorldSpot } from '@shared/maps'
import { placedThing, thingSpot } from '../effects/placed'
import { sideOf } from '../effects/run'
import { findSheet, getSheet } from '../library/sheets'
import { saveInPlay } from '../worlds/playLayer'
import { actorScope, worldScope } from '../worlds/scope'
import { WorldError, worlds } from '../worlds/store'

/**
 * Whatever a Logic Board can be pointed at in one World, by one id: a character, an NPC, a creature, or anything placed
 * on a map. Boards count in tiles and maps in pixels; this is where one becomes the other.
 */
export class BoardThings {
  constructor(private readonly worldId: string) {}

  private get save() {
    return this.worldId && worlds.exists(this.worldId) ? saveInPlay(this.worldId, true) : null
  }

  private sheetOf(id: string) {
    const found = id ? findSheet(id, this.worldId || undefined) : null
    return found ? getSheet(found) : null
  }

  /** The thing with its pieces, or null when there is no such thing in play. */
  find(id: string): GameEntity | null {
    if (!id) return null
    const at = placedRefOf(id)
    const { save } = this
    const inPlay = at
      ? Boolean(save?.placed[placedKey({ ...at, map: mapStateKey(save, at.map) })] && placedThing(this.worldId, at.map, at.id))
      : Boolean((save && beingOf(save, id)) || this.sheetOf(id))
    return inPlay ? sideOf(this.worldId, thingRefOf(id)).entity : null
  }

  get(id: string): GameEntity {
    const thing = this.find(id)
    if (!thing) throw new WorldError(id ? `There is no "${this.nameOf(id) ?? id}" in play.` : 'No character or object is given.')
    return thing
  }

  /** The thing, refused when it is a character no game effect can work on (a sheet with no game data). */
  playing(id: string): GameEntity {
    const thing = this.get(id)
    if (this.isCharacter(id) && !thing.toRecord().comps.length) throw new WorldError(`${this.nameOf(id) ?? thing.name} has no game data.`)
    return thing
  }

  /** Whether it is someone (a character, an NPC, a creature) rather than something placed on a map. */
  isCharacter(id: string): boolean {
    return !placedRefOf(id) && this.nameOf(id) !== null
  }

  nameOf(id: string): string | null {
    const at = placedRefOf(id)
    if (at) return placedThing(this.worldId, at.map, at.id)?.name ?? null
    const { save } = this
    return (save && beingOf(save, id)?.entity.name) || this.sheetOf(id)?.title || null
  }

  private spotOf(id: string): WorldSpot | null {
    return this.save ? thingSpot(this.worldId, id) : null
  }

  /** What a condition reads besides the thing it is asked of: the time, and where the thing is. With no id, only what the World knows. */
  scopeOf(id: string): ConditionScope {
    const { save } = this
    if (!save) throw new WorldError('This world has no save in play.')
    return id ? actorScope(save, id, undefined, (placedRefOf(id) && this.spotOf(id)) || undefined) : worldScope(save)
  }

  /** The tile it is on, on `map`; null when it is somewhere else. */
  tileOn(map: string, id: string): [number, number] | null {
    const spot = this.spotOf(id)
    return spot?.map === map ? this.toTiles(map, spot.at) : null
  }

  /** What a board can say about it: only what it has. Null when there is no such thing. */
  info(id: string): LogicThingInfo | null {
    const name = id ? this.nameOf(id) : null
    if (name === null) return null
    const thing = this.find(id)
    const health = thing && healthOf(thing)
    const spot = this.spotOf(id)
    const map = spot && writeMapRef({ kind: 'world', world: this.worldId, map: spot.map, inside: spot.layer })
    return { id, name, map, position: spot && this.toTiles(spot.map, spot.at), hp: health?.get() ?? null, maxHp: health?.max() ?? null }
  }

  toTiles(map: string, at: Point): [number, number] | null {
    const tile = worlds.outlineUse(this.worldId, map)?.instance.tile
    return tile ? [at.x / tile.w, at.y / tile.h] : null
  }

  toPixels(map: string, [x, y]: readonly [number, number]): Point | null {
    const tile = worlds.outlineUse(this.worldId, map)?.instance.tile
    return tile ? { x: Math.round(x * tile.w), y: Math.round(y * tile.h) } : null
  }
}
