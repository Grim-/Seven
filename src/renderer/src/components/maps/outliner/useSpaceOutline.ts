import { useMemo } from 'react'
import { mapObjects, mapThingKey, PROP_THING, SPAWNER_THING, type MapData, type MapLayer, type MapLayerData } from '@shared/maps'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { layerTypeOf } from '../layerTypes'

/** Things of one look in a space (every campfire), counted as one row. */
export interface OutlineGroup {
  key: string
  name: string
  image?: string
  /** Their ids, and their thing keys for picking. */
  ids: string[]
  things: string[]
}

/** One space's part of the outline: its map layer, its layer rows, and its props and spawners counted by look. */
export interface OutlineSection {
  layer: MapLayerData
  /** Its layer rows, top to bottom (things only counted are left out). */
  rows: MapLayer[]
  props: OutlineGroup[]
  spawners: OutlineGroup[]
}

const counted = (layer: MapLayer) => Boolean(layerTypeOf(layer)?.counted)

function add(groups: Map<string, OutlineGroup>, key: string, name: string, image: string | undefined, id: string, thing: string) {
  const group = groups.get(key) ?? { key, name, image, ids: [], things: [] }
  group.ids.push(id)
  group.things.push(thing)
  groups.set(key, group)
}

/** The map as the layer list shows it: a section for each space (map layer), with what is in it. */
export function useSpaceOutline(map: MapData): OutlineSection[] {
  return useMemo(
    () =>
      mapSpaces(map).map((layer) => {
        const props = new Map<string, OutlineGroup>()
        const spawners = new Map<string, OutlineGroup>()
        for (const o of mapObjects(layer.layers)) add(props, o.image ?? o.name, o.name || 'Prop', o.image, o.id, mapThingKey(PROP_THING, o.id))
        for (const s of layer.spawners ?? []) add(spawners, s.monsterId, s.name, undefined, s.id, mapThingKey(SPAWNER_THING, s.id))
        return { layer, rows: layer.layers.filter((l) => !counted(l)), props: [...props.values()], spawners: [...spawners.values()] }
      }),
    [map]
  )
}
