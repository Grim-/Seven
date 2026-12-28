import { notFound } from '@shared/errors'
import { mapObjects, type MapData, type WorldMapUse } from '@shared/maps'
import { outlineEdit } from '@shared/mapLayers'
import { placeName, PLACE_TYPE_KEY } from '@shared/world'
import { freeName } from '../library/packing'
import { maps } from '../maps/store'
import { mapsLedTo, swapMapRefs } from '../portability/kindPackers'
import { engineWork } from '../util/work'
import { WorldError, worlds, type MapLink } from './store'

/**
 * A world's own maps: any number of copies of the maps made in Map Studio (the templates), each with its own id, name
 * and edits. A map whose objects lead to other maps brings a copy of each with it.
 */

/** A map with the maps its objects lead to renamed by `to` (undefined leaves one as it is). */
const linked = (to: (map: string) => string | undefined): MapLink => (map) => swapMapRefs(map, (id, kind) => (kind === 'map' ? (to(id) ?? id) : id))

const outlineOf = (template: string): MapData | null => maps.outline(template)?.map ?? null
const ledToBy = (template: MapData): string[] => mapsLedTo(template.layers).filter((id) => id !== template.id)

/** The maps adding `template` to a world brings: itself first, then each its objects lead to, and theirs. Ones in `known` are there already. */
export function mapsBrought(template: string, known: ReadonlySet<string> = new Set()): { id: string; name: string }[] {
  const first = outlineOf(template)
  if (!first) throw notFound(new WorldError(`There is no map "${template}" in Map Studio.`))
  const found = new Map<string, string>()
  const next: MapData[] = [first]
  for (let map = next.shift(); map; map = next.shift()) {
    if (found.has(map.id)) continue
    found.set(map.id, map.name)
    next.push(...ledToBy(map).flatMap((id) => (known.has(id) || found.has(id) ? [] : (outlineOf(id) ?? []))))
  }
  return [...found].map(([id, name]) => ({ id, name }))
}

/**
 * Gives a world its own copy of a Map Studio map, and one of each map its objects lead to; all of them, or none when it
 * is stopped (null) or fails. `known` names the maps of this world that already stand for a template.
 */
export async function addWorldMap(world: string, template: string, name: string | null = null, known: Record<string, string> = {}): Promise<string | null> {
  const brought = mapsBrought(template, new Set(Object.keys(known)))
  const ids: Record<string, string> = { ...known, ...Object.fromEntries(brought.map(({ id }) => [id, worlds.claimMapId(world, id)])) }
  const names = new Set(worlds.outlineUses(world).map((u) => u.instance.name.toLowerCase()))
  const title = (map: { id: string; name: string }) => {
    const free = freeName((map.id === template && name?.trim()) || map.name, (n) => names.has(n.toLowerCase()))
    names.add(free.toLowerCase())
    return free
  }
  try {
    return await engineWork.run(
      { label: `Adding ${brought[0].name}`, area: 'maps', unit: 'maps', total: brought.length, subject: template, made: { kind: 'world', id: world }, cancellable: true },
      async (work) => {
        const uses: WorldMapUse[] = []
        for (const map of brought) {
          // A turn between maps, so stopping it is heard.
          await new Promise((next) => setTimeout(next, 0))
          if (work.signal.aborted) return null
          const leads = ledToBy(outlineOf(map.id)!).flatMap((id) => (ids[id] ? [[id, ids[id]]] : []))
          uses.push(worlds.copyTemplate(world, { map: ids[map.id], template: map.id, name: title(map), leadsTo: Object.fromEntries(leads) }, linked((id) => ids[id])))
          work.step()
        }
        worlds.addMaps(world, uses)
        return ids[template]
      }
    )
  } finally {
    worlds.dropCopies(world, brought.map(({ id }) => ids[id]))
  }
}

/** Brings one of a world's maps up to its template, with a copy of any map the template newly leads to. A map the world removed stays removed. */
export async function refreshWorldMap(world: string, map: string, reset: boolean): Promise<WorldMapUse> {
  const use = worlds.outlineUse(world, map)
  if (!use) throw notFound(new WorldError(`${world} has no map ${map}.`))
  const template = outlineOf(use.template)
  if (!template) throw notFound(new WorldError(`${use.instance.name} was made from a map that is no longer in Map Studio.`))
  const leadsTo: Record<string, string> = { ...use.leadsTo }
  for (const id of ledToBy(template)) {
    if (leadsTo[id] || !outlineOf(id)) continue
    const added = await addWorldMap(world, id, null, { [use.template]: map, ...leadsTo })
    if (!added) throw new WorldError(`${use.instance.name} was left as it was: adding the maps it now leads to was stopped.`)
    leadsTo[id] = added
  }
  const has = new Set(worlds.mapTemplates(world).map((m) => m.map))
  return worlds.refreshMap(world, map, reset, linked((id) => (id === use.template ? map : leadsTo[id] && !has.has(leadsTo[id]) ? '' : leadsTo[id])), leadsTo)
}

/** What on a world's other maps leads to one of its maps: Places by their doors, and objects. */
export function leadingTo(world: string, map: string): { map: string; mapName: string; name: string }[] {
  const places = worlds.entities(world, PLACE_TYPE_KEY, true, 'template')
  return worlds.outlineUses(world).flatMap((use) => {
    if (use.map === map) return []
    const doors = Object.entries(use.entrances ?? {}).filter(([, e]) => e.doors.some((d) => d.destination === map)).map(([key]) => placeName(places, key))
    const objects = mapObjects(use.instance.layers).filter((o) => mapsLedTo([o]).includes(map)).map((o) => o.name)
    return [...doors, ...objects].map((name) => ({ map: use.map, mapName: use.instance.name, name }))
  })
}

/** Removes a map from a world; whatever led to it leads nowhere. Its template stays in Map Studio. */
export function removeWorldMap(world: string, map: string): WorldMapUse[] {
  worlds.dropMap(world, map)
  for (const { use, layers } of worlds.mapOutlineList(world)) {
    if (!mapsLedTo(use.instance.layers).includes(map)) continue
    worlds.saveMapParts(world, use, outlineEdit({ map: use.instance, layers }, linked((id) => (id === map ? '' : id))(use.instance)))
  }
  return worlds.outlineUses(world)
}
