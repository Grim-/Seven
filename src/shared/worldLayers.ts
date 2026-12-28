import { obj, str, type WorldMapUse } from './maps'
import { recordKey } from './world'

/**
 * A world layer: a whole set of a world's maps stacked above or below the others (an overworld under this one reached
 * through a cave, a world under the sea). Never an editor map layer. `depth` orders them: 0 is the ground, below is
 * negative, above is positive, and layers at the same depth sit beside each other. A map is on at most one layer; a map
 * on none is on the ground with the world's other unlayered maps.
 */
export interface WorldLayerDef {
  id: string
  name: string
  depth: number
  maps: string[]
}

/** A place door that leads from a map on one world layer to a map on another (null: no layer). Its way back is the visit it starts. */
export interface WorldLayerJoin {
  place: string
  door: string
  label: string
  fromMap: string
  toMap: string
  from: string | null
  to: string | null
}

/** The world layers a world's map document keeps (`worldLayers`); throws when one is broken or a map is on two. */
export function cleanWorldLayers(document: unknown): WorldLayerDef[] {
  const raw = obj(document).worldLayers
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw new Error('World layers must be a list.')
  const ids = new Set<string>()
  const placed = new Map<string, string>()
  return raw.map((entry) => {
    const layer = obj(entry)
    const id = str(layer.id).trim()
    const name = str(layer.name).trim()
    const depth = layer.depth
    const listed = layer.maps
    if (!id || ids.has(id)) throw new Error('Missing or duplicate world layer: ' + (id || '(no id)'))
    if (!name) throw new Error('World layer ' + id + ' has no name.')
    if (typeof depth !== 'number' || !Number.isInteger(depth)) throw new Error('World layer ' + id + ' needs a whole-number depth.')
    if (!Array.isArray(listed) || !listed.every((m): m is string => typeof m === 'string' && m.length > 0)) throw new Error('World layer ' + id + ' lists its maps by id.')
    ids.add(id)
    const maps: string[] = listed
    for (const map of maps) {
      const other = placed.get(map)
      if (other !== undefined) throw new Error('Map ' + map + ' is on world layers ' + other + ' and ' + id + '.')
      placed.set(map, id)
    }
    return { id, name, depth, maps: [...maps] }
  })
}

/** Top first: highest depth, then by name. */
export function worldLayersInOrder(layers: readonly WorldLayerDef[]): WorldLayerDef[] {
  return [...layers].sort((a, b) => b.depth - a.depth || a.name.localeCompare(b.name))
}

/** The world layer a map is on, or null when it is on none. */
export function worldLayerOf(layers: readonly WorldLayerDef[], map: string): WorldLayerDef | null {
  return layers.find((l) => l.maps.includes(map)) ?? null
}

/** "ground", "2 below", "1 above". */
export function depthLabel(depth: number): string {
  if (depth === 0) return 'ground'
  return Math.abs(depth) + (depth < 0 ? ' below' : ' above')
}

/** Every place door that crosses from one world layer to another. */
export function worldLayerJoins(layers: readonly WorldLayerDef[], uses: readonly WorldMapUse[]): WorldLayerJoin[] {
  const layerOf = (map: string) => worldLayerOf(layers, map)?.id ?? null
  return uses.flatMap((use) =>
    Object.entries(use.entrances ?? {}).flatMap(([place, entrance]) =>
      entrance.doors.flatMap((door) => {
        const from = layerOf(use.map)
        const to = layerOf(door.destination)
        return from === to ? [] : [{ place, door: door.id, label: door.label, fromMap: use.map, toMap: door.destination, from, to }]
      })
    )
  )
}

/** A new world layer named `name` at `depth`, with an id no other layer has. */
export function addWorldLayer(layers: readonly WorldLayerDef[], name: string, depth: number): WorldLayerDef[] {
  const clean = name.trim()
  if (!clean) throw new Error('Name the world layer.')
  const base = recordKey(clean).replace(/[^a-z0-9_-]/g, '') || 'layer'
  const taken = new Set(layers.map((l) => l.id))
  let id = base
  for (let n = 2; taken.has(id); n++) id = base + '_' + n
  return [...layers, { id, name: clean, depth: Math.round(depth), maps: [] }]
}

/** `change` applied to one world layer; throws when there is no such layer. */
export function changeWorldLayer(layers: readonly WorldLayerDef[], id: string, change: Partial<Pick<WorldLayerDef, 'name' | 'depth'>>): WorldLayerDef[] {
  if (!layers.some((l) => l.id === id)) throw new Error('There is no world layer ' + id + '.')
  const name = change.name?.trim()
  if (change.name !== undefined && !name) throw new Error('Name the world layer.')
  return layers.map((l) => (l.id === id ? { ...l, ...(name ? { name } : {}), ...(change.depth !== undefined ? { depth: Math.round(change.depth) } : {}) } : l))
}

/** Without one world layer; its maps are left on no layer. */
export function removeWorldLayer(layers: readonly WorldLayerDef[], id: string): WorldLayerDef[] {
  return layers.filter((l) => l.id !== id)
}

/** `map` moved onto world layer `layer` (null: onto none). */
export function withMapOnLayer(layers: readonly WorldLayerDef[], map: string, layer: string | null): WorldLayerDef[] {
  if (layer !== null && !layers.some((l) => l.id === layer)) throw new Error('There is no world layer ' + layer + '.')
  return layers.map((l) => {
    const maps = l.maps.filter((m) => m !== map)
    return { ...l, maps: l.id === layer ? [...maps, map] : maps }
  })
}
