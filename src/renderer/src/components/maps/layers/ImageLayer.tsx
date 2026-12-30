import { useContext } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import type { ImageLayerData } from '@shared/maps'
import { registerLayerType } from '../layerTypes'
import { paintPicture } from '../../../game/map/paintPicture'
import { MapObjects } from '../mapObjects'
import { PictureBox } from './PictureBox'

export function ImageLayer({ layer }: { layer: ImageLayerData }) {
  const handlers = useContext(MapObjects)
  const editing = Boolean(handlers.onChange) && handlers.selected === layer.id
  return <PictureBox layer={layer} editing={editing} selected={editing} hit={editing} snapTile={handlers.snapTile} onChange={(patch) => handlers.onChange?.(layer.id, patch)} />
}

registerLayerType('image', {
  tag: 'Image',
  label: () => 'Image Layer',
  Icon: () => <ImageIcon className="h-3.5 w-3.5 text-tint-cyan" />,
  Layer: ImageLayer,
  paint: paintPicture
})
