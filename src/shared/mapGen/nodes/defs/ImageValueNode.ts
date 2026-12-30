import { IMAGE_TYPE, imageValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class ImageValueNode extends ValueNodeDef {
  readonly id = 'value_image'
  readonly label = 'Image Value'
  readonly icon = 'Image'
  readonly order = 13
  readonly does = 'One picture: wire it into the Picture of an Image node, as many as should share it.'
  readonly valueType = IMAGE_TYPE
  readonly value = imageValue('')
}

registerMapNode(new ImageValueNode())
