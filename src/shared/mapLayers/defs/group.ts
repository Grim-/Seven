import { cleanLayers, type GroupLayerData } from '../../maps'
import { boundsAround } from '../../shapes'
import { mapLayerType, registerMapLayerType, trimmedLayers } from '../registry'

registerMapLayerType<GroupLayerData>({
  kind: 'group',
  ground: true,
  clean: (v, base) => ({ ...base, kind: 'group', layers: cleanLayers(v.layers) }),
  bounds: (layer, map) =>
    boundsAround(
      layer.layers.flatMap((child) => {
        const box = mapLayerType(child).bounds(child, map)
        return box ? [{ ...box, x: child.offset.x + box.x, y: child.offset.y + box.y }] : []
      })
    ),
  pictures: (layer) => layer.layers.flatMap((child) => mapLayerType(child).pictures(child)),
  trimmed: (layer, keep) => ({ ...layer, layers: trimmedLayers(layer.layers, keep) })
})
