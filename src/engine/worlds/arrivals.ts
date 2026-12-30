import type { GameSave } from '@shared/game/save'
import { OnLeaveWorld } from '@shared/game/signals/movement/OnLeaveWorld'
import { STAND_AT_ARRIVAL } from '@shared/game/arrivals'
import { NAV_READ_BATCH, spaceChunks, walkingNav, type Cell, type MapNav } from '@shared/game/nav'
import { collisionLayersIn, type TileArea } from '@shared/mapLayers'
import { mapMiddle, mapSpace, mapSpaces, mapSpawnSpot } from '@shared/mapLayers/completeMap'
import { GID_MASK, tileLayersIn } from '@shared/mapLayers/tileLayers'
import { mapBounds, offMaps, type MapData, type MapSpace, type MapSpot, type Standing } from '@shared/maps'
import { boundsHold, type Point } from '@shared/shapes'
import { PLACE_TYPE_KEY } from '@shared/world'
import { gameCatalog } from '../../modules/game/characters'
import { report } from '../util/report'
import { EngineHeldMap } from './heldMaps'
import { activeMap } from './activeMap'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { resolveTokens, restand } from './tokenSources'
import { left } from './leaving/bus'

left.on(OnLeaveWorld.id, (news) => {
  news.save = { ...news.save, stand: offMaps(news.save.stand, news.payload.who) }
})

/** How far (map pixels) a point is from the nearest edge of a tile area; 0 inside it. */
function reachTo({ column, row, columns, rows }: TileArea, tile: { w: number; h: number }, at: Point): number {
  const dx = Math.max(column * tile.w - at.x, 0, at.x - (column + columns) * tile.w)
  const dy = Math.max(row * tile.h - at.y, 0, at.y - (row + rows) * tile.h)
  return Math.hypot(dx, dy)
}

/** Whether any tile layer has a tile at a tile of the space (its chunk held). */
function groundReader(look: EngineHeldMap, map: MapSpace): (column: number, row: number) => boolean {
  const { tile } = map
  const layers = collisionLayersIn(map.layers).map((layer) => ({
    tiles: tileLayersIn(layer.layers),
    left: Math.round(layer.offset.x / Math.max(1, tile.w)),
    top: Math.round(layer.offset.y / Math.max(1, tile.h))
  }))
  return (column, row) => layers.some(({ tiles, left, top }) => tiles.some((t) => (look.held.tile(t, column - left, row - top) & GID_MASK) !== 0))
}

/** The open tile with ground on it nearest `to`, reading chunks nearest first and only until none can hold a nearer one; null when there is none. */
function nearestGround(look: EngineHeldMap, map: MapSpace, nav: MapNav, to: Point): Cell | null {
  const { grid } = nav
  const ground = groundReader(look, map)
  // Before anything is held, the chunks still to be read are all those something is kept in.
  const chunks = nav
    .missing()
    .map((chunk) => ({ chunk, tiles: grid.chunkTiles(chunk)! }))
    .map((c) => ({ ...c, away: reachTo(c.tiles, map.tile, to) }))
    .sort((a, b) => a.away - b.away)
  let best: Cell | null = null
  let bestAway = Infinity
  for (let at = 0; at < chunks.length; at += NAV_READ_BATCH) {
    const batch = chunks.slice(at, at + NAV_READ_BATCH).filter((c) => c.away < bestAway)
    if (!batch.length) break
    const keys = batch.map((c) => c.chunk)
    look.read(spaceChunks(nav, map.space, keys))
    nav.hold(keys)
    for (const { tiles } of batch) {
      for (let r = tiles.row; r < tiles.row + tiles.rows; r++) {
        for (let c = tiles.column; c < tiles.column + tiles.columns; c++) {
          const centre = grid.centre(c, r)
          const away = Math.hypot(centre.x - to.x, centre.y - to.y)
          if (away >= bestAway || !grid.open(c, r) || !ground(c, r)) continue
          best = [c, r]
          bestAway = away
        }
      }
    }
    nav.drop(keys)
    look.held.keep([])
  }
  return best
}

/** `spot` itself when it is open, else the open ground nearest it in the same map layer; null when there is none. Only the chunk under an open spot is read. */
export function openSpot(look: EngineHeldMap, save: GameSave, { layer, at }: MapSpot): MapSpot | null {
  if (!mapSpaces(look.outline).some((l) => l.id === layer)) return null
  const map = mapSpace(look.outline, layer)
  const nav = walkingNav(map, gameCatalog(), save.thingFlags, undefined, { reader: look.held })
  if (boundsHold(mapBounds(map), at)) {
    const tile = look.tilesBetween(layer, at, at)
    const chunks = nav.chunksIn(tile)
    look.read([tile])
    nav.hold(chunks)
    if (nav.grid.open(...nav.grid.cellOf(at))) return { layer, at }
    nav.drop(chunks)
  }
  const cell = nearestGround(look, map, nav, at)
  return cell ? { layer, at: nav.grid.centre(...cell) } : null
}

/**
 * Where someone arriving on a map with no place to arrive at stands: its spawn point, else the open ground nearest the
 * middle of its first map layer (the middle itself when nothing on it is open ground). `save` reads the map as it
 * stands in that save; null for one being made.
 */
export function arrivalSpot(world: string, mapId: string, save: GameSave | null): MapSpot {
  const outline = worlds.mapOutline(world, mapId)
  if (!outline) throw new WorldError(`${mapId} is not one of this world's maps.`)
  const spawn = mapSpawnSpot(outline.use.instance)
  if (spawn) return spawn
  const look = save ? activeMap(world, save, outline, worlds.entities(world, PLACE_TYPE_KEY, false)) : new EngineHeldMap(world, outline)
  const middle = mapMiddle(look.outline)
  const map = mapSpace(look.outline, middle.layer)
  const nav = walkingNav(map, gameCatalog(), save?.thingFlags ?? {}, undefined, { reader: look.held })
  const cell = nearestGround(look, map, nav, middle.at)
  return cell ? { layer: middle.layer, at: nav.grid.centre(...cell) } : middle
}

/** Stands someone at a map's arrival spot in a save, off any other map; everyone else stays. */
export function standAtArrival(id: string, map: string, token: string): GameSave {
  const save = saves.get(id)
  const spot = arrivalSpot(save.world, map, save)
  const elsewhere: GameSave = { ...save, stand: { ...offMaps(save.stand, token), [map]: save.stand[map] ?? {} } }
  const here = elsewhere.stand[map]
  return saves.write(restand(elsewhere, map, { ...here, [token]: { ...here[token], ...spot } }))
}

/** Whether a spot is on a map: in a map layer it has, inside its area. */
const onMap = (map: MapData, { layer, at }: Standing): boolean => mapSpaces(map).some((l) => l.id === layer) && boundsHold(mapBounds(mapSpace(map, layer)), at)

/** Everyone a save has standing on a map outside what is left of it (it was trimmed, or taken fresh from its template). */
export const strandedOn = (map: MapData, stand: Record<string, Standing>): string[] => Object.keys(stand).filter((token) => !onMap(map, stand[token]))

/** Says in Problems who the save in play has standing off this map, each with a way to stand them where arrivals do; nobody is moved. */
export function reportStranded(world: string, mapId: string): void {
  const save = saveInPlay(world, false)
  const map = save ? worlds.outlineUse(world, mapId)?.instance : null
  if (!save || !map) return
  for (const { token, name } of resolveTokens(strandedOn(map, save.stand[mapId] ?? {}), save, world)) {
    report('warning', 'play', `${name} stands outside ${map.name} in ${save.name}: that part of the map is gone.`, { fix: { id: STAND_AT_ARRIVAL, args: { id: save.id, map: mapId, token } } })
  }
}
