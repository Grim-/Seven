import { mapPoint } from '@shared/game/core/params'
import { areaBounds } from '@shared/mapLayers/area'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { mapCenter, type MapData } from '@shared/maps'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useLive } from '../../../lib/useLive'
import { BrowsePick, VectorField } from '../../ui'
import { MapSpacePick } from '../../maps/MapSpacePick'
import { readMapIn, useMapIn } from '../../maps/useMap'
import { WorldMapPick } from '../../worlds/WorldMapPick'
import { useWorldScope } from '../worldScope'
import { registerParamEditor, type ParamEditorProps } from './registry'

/** The centre of one of a map's map layers, as a map point. */
function centreOf(map: MapData, layer: string) {
  return { map: map.id, layer, at: mapCenter(mapSpace(map, layer)) }
}

function MapPointParam({ value, onChange }: ParamEditorProps) {
  const world = useWorldScope()
  const point = mapPoint(value)
  const id = point?.map ?? ''
  const map = useMapIn(world, id)
  const spawns = useLive(() => (id ? engine('maps.spawns', { id, world }) : Promise.resolve([])), ['worlds.changed', 'maps.changed'], [world, id]) ?? []
  // A picked map starts at the centre of its first map layer.
  const pickMap = (key: string) =>
    readMapIn(world, key)
      .then((picked) => {
        const first = picked ? mapSpaces(picked)[0] : undefined
        if (!picked || !first) throw new Error('That map has no map layer to stand on.')
        onChange(centreOf(picked, first.id))
      })
      .catch(failed('Could not pick that map'))
  const spawnKey = (s: (typeof spawns)[number]) => `${s.world}:${s.place}`
  const chosen = point ? spawns.find((s) => s.place === point.place && s.spot.layer === point.layer && s.spot.at.x === point.at.x && s.spot.at.y === point.at.y) : undefined
  const space = map && point ? mapSpaces(map).find((l) => l.id === point.layer) : undefined
  const box = map && space ? areaBounds(space.area, map.tile) : null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <WorldMapPick className="w-56" value={id} onChange={(key) => (key ? pickMap(key) : onChange(null))} />
      {map && <MapSpacePick map={map} value={point?.layer ?? ''} onChange={(layer) => layer && onChange(centreOf(map, layer))} />}
      {point && box && (
        <>
          <BrowsePick
            className="w-48"
            value={chosen ? spawnKey(chosen) : null}
            options={spawns.map((s) => ({ value: spawnKey(s), label: s.place, group: s.world }))}
            placeholder="Custom point"
            onChange={(key) => {
              const spawn = spawns.find((s) => spawnKey(s) === key)
              onChange(spawn ? { map: id, layer: spawn.spot.layer, at: spawn.spot.at, place: spawn.place } : { map: id, layer: point.layer, at: point.at })
            }}
          />
          <VectorField
            value={[point.at.x, point.at.y]}
            min={Math.min(box.x, box.y)}
            max={Math.max(box.x + box.w, box.y + box.h)}
            linkable={false}
            onChange={([x, y]) => onChange({ map: id, layer: point.layer, at: { x, y } })}
          />
        </>
      )}
    </div>
  )
}

registerParamEditor('mapPoint', { Editor: MapPointParam, wide: true })
