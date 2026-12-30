import { notFound } from '@shared/errors'
import { mapObjects, type WorldMapUse } from '@shared/maps'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { MAP_SEGMENT, worldLink } from '@shared/world'
import type { KindChildInput } from '../library/defs/types'
import { placeChild, sheetChild, worldPlaces } from '../library/defs/worlds'
import { mapsLedTo } from '../portability/kindPackers'
import { WorldMapsInPlay } from './heldMaps'
import { registerWorldPart } from './parts'
import { whoIsHere } from './presence'
import { WorldError, worlds } from './store'
import { leadingTo, removeWorldMap } from './worldMaps'

const usesOf = (world: string): WorldMapUse[] => (worlds.exists(world) ? WorldMapsInPlay.geography(world).uses : [])

function useOf(world: string, key: string): WorldMapUse {
  const use = usesOf(world).find((u) => u.map === key)
  if (!use) throw notFound(new WorldError(`${world} has no map ${key}.`))
  return use
}

/** The world's own maps a map of it leads to, by its doors and its objects. */
function leadsTo(world: string, use: WorldMapUse): string[] {
  const own = new Set(usesOf(world).map((u) => u.map))
  const doors = Object.values(use.entrances ?? {}).flatMap((e) => e.doors.map((d) => d.destination))
  return [...new Set([...doors, ...mapsLedTo(use.instance.layers)])].filter((id) => id !== use.map && own.has(id))
}

function markdown(world: string, key: string): string {
  const use = useOf(world, key)
  const places = Object.keys(use.entrances ?? {})
  const to = leadsTo(world, use)
  const from = [...new Set(leadingTo(world, key).map((l) => l.map))]
  const link = (id: string) => worldLink(world, MAP_SEGMENT, id)
  return [
    `# ${use.instance.name}`,
    `world: ${worlds.meta(world).name}`,
    `id: ${use.map}`,
    ...(worlds.mainMap(world) === key ? ['main map: yes'] : []),
    `made from: @map:${use.template}`,
    `map layers: ${mapSpaces(use.instance).map((l) => `${l.name} (${l.id})`).join(', ')}`,
    ...(places.length ? [`places: ${places.map((id) => worldLink(world, 'place', id)).join(' ')}`] : []),
    ...(to.length ? [`leads to: ${to.map(link).join(' ')}`] : []),
    ...(from.length ? [`led to from: ${from.map(link).join(' ')}`] : [])
  ].join('\n')
}

registerWorldPart(MAP_SEGMENT, {
  has: (world, key) => usesOf(world).some((u) => u.map === key),
  title: (world, key) => useOf(world, key).instance.name,
  line: (world) => `map in ${worlds.meta(world).name}`,
  card: markdown,
  fields: (world, key) => [{ name: 'map', text: markdown(world, key) }],
  data: (world, key) => useOf(world, key),
  remove: (world, key) => void removeWorldMap(world, key),
  resolve: (world, path) => {
    const want = path.join('/').toLowerCase()
    const use = usesOf(world).find((u) => u.map === want || u.instance.name.toLowerCase() === want)
    return use ? `${MAP_SEGMENT}/${use.map}` : null
  },
  top: true,
  children: (world) => usesOf(world).map((u) => ({ kind: 'world', id: `${world}/${MAP_SEGMENT}/${u.map}`, title: u.instance.name })),
  inside: (world, key) => {
    const use = useOf(world, key)
    const bindings = use.entrances ?? {}
    const places = worldPlaces(world)
    const bound = new Set(Object.values(bindings).map((entry) => entry.object))
    const present = new Set(Object.values(whoIsHere(world)).flatMap((list) => list.map((v) => v.sheet)))
    const outermost = (place: string) => {
      const parent = places[place]?.Inside
      return Boolean(places[place]) && !(typeof parent === 'string' && bindings[parent])
    }
    return [
      ...Object.keys(bindings).filter(outermost).map((place): KindChildInput => placeChild(world, place, places)),
      ...Object.keys(use.stand).filter((sheet) => !present.has(sheet)).map(sheetChild),
      ...mapObjects(use.instance.layers).filter((o) => !bound.has(o.id)).map((o): KindChildInput => ({ kind: 'map_object', id: [key, o.id, world].join('/'), title: o.name }))
    ]
  },
  search: (world, query, worldName) => {
    const q = query.trim().toLowerCase()
    return usesOf(world)
      .filter((u) => !q || u.instance.name.toLowerCase().includes(q) || u.map.toLowerCase().includes(q) || worldName.toLowerCase().includes(q))
      .map((u) => ({ kind: 'world', id: `${world}/${MAP_SEGMENT}/${u.map}`, title: u.instance.name, excerpt: `map in ${worldName}` }))
  }
})
