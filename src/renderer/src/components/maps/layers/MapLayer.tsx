import { Flag, Map as MapIcon } from 'lucide-react'
import type { MapLayerData, MapSpace } from '@shared/maps'
import { useViewZoom } from '../../space/viewZoom'
import { LayerStack } from '../LayerStack'
import { registerLayerType } from '../layerTypes'

/** A map's landmarks, a flag at each, kept the same size on screen at any zoom. */
function Landmarks({ layer, map }: { layer: MapLayerData; map: MapSpace }) {
  const zoom = useViewZoom()
  return (
    <>
      {(layer.landmarks ?? []).map((l) => (
        <div
          key={l.id}
          title={l.name}
          className="absolute flex items-center gap-1 border border-accent/60 tone-panel-85 px-1 py-0.5 font-label text-[10px] text-accent"
          style={{ left: (l.column + 0.5) * map.tile.w, top: (l.row + 0.5) * map.tile.h, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
        >
          <Flag className="h-3 w-3" />
          {l.name}
        </div>
      ))}
    </>
  )
}

export function MapLayer({ layer, map }: { layer: MapLayerData; map: MapSpace }) {
  return (
    <>
      <LayerStack map={map} layers={layer.layers} />
      <Landmarks layer={layer} map={map} />
    </>
  )
}

registerLayerType('map', {
  tag: 'Map',
  label: () => 'Map',
  Icon: () => <MapIcon className="h-3.5 w-3.5 text-accent" />,
  Layer: MapLayer,
  paint: (layer, ctx) => ctx.paint(layer.layers)
})
