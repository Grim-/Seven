import { Folder, FolderOpen } from 'lucide-react'
import type { GroupLayerData, MapSpace } from '@shared/maps'
import { LayerStack } from '../LayerStack'
import { registerLayerType } from '../layerTypes'

export function GroupLayer({ layer, map }: { layer: GroupLayerData; map: MapSpace }) {
  return <LayerStack map={map} layers={layer.layers} />
}

registerLayerType('group', {
  tag: 'Group',
  label: () => 'Layer Group',
  Icon: ({ open }) => (open ? <FolderOpen className="h-3.5 w-3.5 text-ok" /> : <Folder className="h-3.5 w-3.5 text-ok" />),
  Layer: GroupLayer,
  paint: (layer, ctx) => ctx.paint(layer.layers)
})
