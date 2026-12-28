import { str, type ImageLayerData } from '../../maps'
import { cleanPicture, pictureBounds } from '../picture'
import { registerMapLayerType } from '../registry'

registerMapLayerType<ImageLayerData>({
  kind: 'image',
  ground: true,
  clean: (v, base) => (str(v.image) ? { ...base, kind: 'image', ...cleanPicture(v) } : null),
  bounds: (layer) => pictureBounds(layer),
  pictures: (layer) => [layer.image],
  trimmed: (layer) => layer
})
