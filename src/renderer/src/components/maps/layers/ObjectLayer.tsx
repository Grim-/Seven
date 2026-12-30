import { memo, useContext } from 'react'
import { Box } from 'lucide-react'
import { checkConditionGating, resolveObjectState, type ObjectLayerData } from '@shared/maps'
import { registerLayerType } from '../layerTypes'
import { paintPicture } from '../../../game/map/paintPicture'
import { MapObjects } from '../mapObjects'
import { PictureBox } from './PictureBox'

export const ObjectLayer = memo(function ObjectLayer({ layer }: { layer: ObjectLayerData }) {
  const handlers = useContext(MapObjects)
  const editing = Boolean(handlers.onChange && !handlers.locked?.(layer.id))
  return (
    <PictureBox
      layer={layer}
      editing={editing}
      selected={handlers.selected === layer.id}
      hit={Boolean(handlers.onPick || handlers.onMenu || handlers.onChange)}
      snapTile={handlers.snapTile}
      onChange={(patch) => handlers.onChange?.(layer.id, patch)}
      onPress={(e) => editing && handlers.onPick?.(layer, e)}
      onClick={(e) => !editing && handlers.onPick?.(layer, e)}
      onMenu={(e) => handlers.onMenu?.(layer, e)}
    />
  )
})

registerLayerType('object', {
  tag: 'Object',
  label: () => 'Prop Template',
  counted: 'props',
  Icon: () => <Box className="h-3.5 w-3.5 text-accent" />,
  Layer: ObjectLayer,
  resolve: (layer, { propGating, flags }) => {
    if (!checkConditionGating(propGating?.[layer.id], flags)) return null
    const state = resolveObjectState(layer, flags)
    if (!state.visible) return null
    if (state.image === layer.image && state.opacity === layer.opacity && state.collision === layer.collision) return layer
    return { ...layer, image: state.image, opacity: state.opacity, collision: state.collision }
  },
  paint: (layer, ctx) => {
    const view = paintPicture(layer, ctx)
    ctx.object(view, layer)
    return view
  }
})
