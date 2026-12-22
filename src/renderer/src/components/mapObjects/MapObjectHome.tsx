import { useMemo } from 'react'
import { Box, Upload } from 'lucide-react'
import type { StoredMapObject } from '@shared/game/mapObjects'
import { pieceName } from '@shared/game/core/registry'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import type { KindHomeProps } from '../../registries/kinds'
import { MapPicture } from '../pictures/MapPicture'
import { openPortableExport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem } from '../studio/studioTypes'
import { COLLISION_CHOICES } from '../maps/collisionChoices'
import { createMapObject, mapObjectNewSource } from './mapObjectNewSource'

interface MapObjectItem extends StudioItem {
  object: StoredMapObject
}

const EMPTY: StoredMapObject[] = []

const collisionLabel = (o: StoredMapObject) => COLLISION_CHOICES.find((c) => c.value === o.collision)?.label ?? o.collision

function MapObjectFacts({ object }: { object: StoredMapObject }) {
  return (
    <>
      <span>{collisionLabel(object)} ·</span>
      <span>
        {object.size.w}×{object.size.h}
      </span>
      {(object.comps ?? []).map((c, i) => (
        <span key={`${c.type}:${i}`} className="border border-line/50 px-1 text-tint-cyan">
          {pieceName(c.type)}
        </span>
      ))}
    </>
  )
}

/** Landing page for Map Object Studio, on the shared `StudioHome`. */
export function MapObjectHome({ select }: KindHomeProps) {
  const objects = useLive<StoredMapObject[]>(() => engine('mapObjects.list'), 'mapObjects.changed', []) ?? EMPTY
  const open = (o: StoredMapObject) => select({ kind: 'map_object', id: o.id })
  const sources = useMemo(() => [mapObjectNewSource((o) => select({ kind: 'map_object', id: o.id }))], [select])

  const items = useMemo<MapObjectItem[]>(
    () =>
      [...objects]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((o) => ({
          id: o.id,
          name: o.name,
          description: o.description,
          tags: o.tags,
          object: o,
          facts: <MapObjectFacts object={o} />,
          thumb: () => (o.image ? <MapPicture image={o.image} alt={o.name} className="h-full w-full" /> : <Box className="h-8 w-8 text-faint" />)
        })),
    [objects]
  )

  const update = (o: StoredMapObject, change: Partial<StoredMapObject>, what: string) =>
    void engine('mapObjects.save', { object: { ...o, ...change, updatedAt: Date.now() }, previousId: o.id }).catch(failed(`Could not ${what}`))

  return (
    <StudioHome
      title="Map Object Studio"
      icon={<Box className="h-4.5 w-4.5" />}
      sources={sources}
      source="map_object"
      items={items}
      itemLabel="Objects"
      emptyHint="Press New, or pick a starter above."
      onOpen={(i) => open(i.object)}
      onRename={(i, name) => update(i.object, { name }, `rename "${i.name}"`)}
      onSetTags={(i, tags) => update(i.object, { tags }, `tag "${i.name}"`)}
      onDuplicate={(i) => void createMapObject({ ...structuredClone(i.object), name: `${i.name} Copy` }, open)}
      deleteItem={(i) => engine('mapObjects.delete', { id: i.id })}
      actions={(i) => ({
        menu: [{ label: 'Export…', icon: <Upload className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ kind: 'map_object', entries: [i.id] }) }]
      })}
    />
  )
}
