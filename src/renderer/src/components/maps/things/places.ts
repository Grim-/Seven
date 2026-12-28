import type { MouseEvent } from 'react'
import type { Bounds, Point } from '@shared/shapes'
import { MapCells } from '@shared/game/cells/MapCells'
import { Layers, MapPin } from 'lucide-react'
import { formHas, shapeBounds } from '@shared/shapes'
import { PLACE_THING, REGION_THING } from '@shared/maps'
import { placeName, placeShapes } from '../placeShapes'
import { registerMapThing, thingKey } from './registry'

registerMapThing({
  type: PLACE_THING,
  label: 'Place',
  icon: MapPin,
  rank: 30,
  things: () => []
})

registerMapThing({
  type: 'designator',
  label: 'Zone designator',
  icon: MapPin,
  rank: 10,
  things: ({ props }) =>
    props.onPick || props.onShapeMenu
      ? placeShapes(props.shapes ?? {}, props.places ?? {}).map((s) => ({
          key: thingKey('designator', s.id),
          type: 'designator',
          id: s.id,
          label: s.label,
          rank: 10,
          bounds: shapeBounds(s.form),
          hit: (p) => formHas(s.form, p),
          pick: () => props.onPick?.(s),
          menu: props.onShapeMenu && ((e) => props.onShapeMenu!(e, s))
        }))
      : []
})

registerMapThing({
  type: REGION_THING,
  label: 'Region',
  icon: Layers,
  rank: 5,
  things: ({ props }) => {
    if (!props.cellRegions || !(props.onPickRegion || props.onRegionMenu)) return []
    const owners = props.cellRegions
    const bounds = new Map<string, Bounds>()
    const cells = MapCells.of(props.map)
    for (const cell of cells.all()) {
      const key = owners[cell.id]
      if (!key) continue
      const box = shapeBounds({ kind: 'outline', points: cell.outline })
      const old = bounds.get(key)
      if (!old) bounds.set(key, box)
      else {
        const x = Math.min(old.x, box.x)
        const y = Math.min(old.y, box.y)
        bounds.set(key, { x, y, w: Math.max(old.x + old.w, box.x + box.w) - x, h: Math.max(old.y + old.h, box.y + box.h) - y })
      }
    }
    return [...bounds].map(([id, bounds]) => ({
      key: thingKey(REGION_THING, id), type: REGION_THING, id, bounds, rank: 5,
      label: 'Region · ' + placeName(props.regions ?? {}, id),
      hit: (p: Point) => cells.dataAt(owners, p) === id,
      pick: () => props.onPickRegion?.(id),
      menu: props.onRegionMenu && ((e: MouseEvent) => props.onRegionMenu!(e, id))
    }))
  }
})
