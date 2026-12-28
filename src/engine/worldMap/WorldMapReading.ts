import { notFound } from '@shared/errors'
import { placedKey } from '@shared/effects'
import { GameEntity } from '@shared/game/core'
import { mapStateKey } from '@shared/game/interior'
import { standingIn } from '@shared/game/save'
import { resolveRegionAt } from '@shared/game/zones'
import { placePath } from '@shared/maps'
import { PLACE_TYPE_KEY, type WorldEntity } from '@shared/world'
import type { MapReader } from '@shared/worldMap/MapReader'
import { WorldMapKnowledge } from '@shared/worldMap/WorldMapKnowledge'
import type { WorldMapRead } from '@shared/worldMap/WorldMapRead'
import { gameCatalog } from '../../modules/game/characters'
import { sheetIn } from '../library/holds'
import { findSheet } from '../library/sheets'
import { characterBody } from '../worlds/forms/body'
import { WorldMapsInPlay } from '../worlds/heldMaps'
import { placedThing } from '../effects/placed'
import { spawnedRecord } from '../worlds/placedSpawn'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { placesOfActor } from '../worlds/presence'
import { WorldError, worlds } from '../worlds/store'
import { knowledgeSources } from './knowledgeSources'

// Every file in sources/ registers one way of knowing.
import.meta.glob('./sources/*.ts', { eager: true })

/**
 * What readers know of one world's maps in one of its games, built by running every registered knowledge source in
 * order. It reads the save and the maps' outlines, and only the chunks under where people stand.
 */
export class WorldMapReading {
  private readonly maps: WorldMapsInPlay
  private places: Record<string, WorldEntity> | null = null

  constructor(readonly world: string) {
    this.maps = new WorldMapsInPlay(world)
  }

  /** What `reader` knows in the game `saveId`, or in the game in play when it is null (plus any `placed` chart object consulted). */
  read(reader: string, saveId: string | null = null, placed: { map: string; id: string } | null = null): WorldMapRead {
    const save = saveId ? saves.read(saveId) : saveInPlay(this.world, false)
    if (!save || save.world !== this.world) throw notFound(new WorldError(saveId ? `${saveId} is not a game of ${this.world}.` : `${this.world} has no game in play.`))
    if (!save.characters[reader]) throw notFound(new WorldError(`${reader} is not in ${save.name}.`))
    const cat = gameCatalog()
    const chartRecord =
      placed
        ? (save.placed[placedKey({ map: mapStateKey(save, placed.map), id: placed.id })] ??
          (() => {
            const found = placedThing(this.world, placed.map, placed.id)
            return found ? spawnedRecord(placedKey(placed), found, cat) : null
          })())
        : null
    const chartThing = chartRecord ? GameEntity.fromRecord(chartRecord, cat) : null
    const uses = this.maps.uses
    const sheet = findSheet(reader, this.world)
    const regions = new Map<string, string | null>()
    const context: MapReader = {
      world: this.world,
      reader,
      save,
      body: characterBody(save, reader, cat),
      chartThing,
      sheet: sheet ? sheetIn(sheet, save.almanacId ?? null) : null,
      uses,
      standing: (actor) => standingIn(save, uses, actor),
      regionOf: (actor) => {
        if (!regions.has(actor)) {
          const spot = standingIn(save, uses, actor)
          const use = spot ? uses.find((u) => u.map === spot.map) : undefined
          regions.set(actor, spot && use ? resolveRegionAt(spot, use, undefined, undefined, null, this.maps.lookOf(use)) : null)
        }
        return regions.get(actor) ?? null
      },
      placesOf: (actor) => {
        const places = (this.places ??= worlds.entities(this.world, PLACE_TYPE_KEY, false))
        const at = placesOfActor(this.world, save, uses, places, actor, save.characters[actor]?.where ?? '')
        return [...new Set(at.flatMap((key) => placePath(places, key)))]
      }
    }
    const into = new WorldMapKnowledge(this.world, reader)
    for (const source of knowledgeSources.list()) source.gather(context, into)
    return into.read()
  }
}
