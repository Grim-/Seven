import { gridOf, numberValue, type MapInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode, type MapRefIssue } from '@shared/extensions/mapGen/nodes'
import { PICTURE_CONTROL } from '../../controls'
import { mapGenHost } from '../../host'
import { fieldValue, notPlaced, numIn } from '../io'
import { FloatPort, IntPort, Vec2Port, colorFieldPort } from '../ports'

export class ImageNode extends MapNodeDef {
  readonly id = 'image_field'
  readonly label = 'Image'
  readonly group = 'Inputs & Values'
  readonly order = 12
  readonly description =
    'A picture as values, one pixel per cell from the map’s top-left, at the picture’s own size unless Size is set: custom noise, painted shapes, height maps. Cells past its edge are 0 (Alpha 0).'
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2Port('size', 'Size', { hint: 'Cells wide × high; 0 = the picture’s own pixels', default: [0, 0], span: { min: 0, max: 4096, step: 1 } }),
    new IntPort('repeat', 'Tile', { hint: 'How many times the picture repeats within Size', default: 1, span: { min: 1, max: 16, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    colorFieldPort(),
    new FloatPort('brightness', 'Brightness', { hint: '0 black – 1 white' })
  ]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'image', label: 'Picture', control: { id: PICTURE_CONTROL }, default: '', group: 'Image' }]
  readonly look: GraphNodeLook = { picture: 'color' }
  /** A picture is a grid of its own size, not laid over the map. */
  readonly placed = notPlaced
  /** Reads its picture's pixels from the window. */
  readonly needsHost = () => true

  validateRefs(nodeId: string, params: Record<string, unknown>, hasAsset?: (id: string) => boolean): MapRefIssue[] {
    const img = String(params.image ?? '').trim()
    if (!img) {
      return [{ key: `ref:image:${nodeId}`, nodeId, severity: 'warning', kind: 'image', ref: '', message: 'Pick a picture on this Image node.' }]
    }
    if (hasAsset && !hasAsset(img)) {
      return [{ key: `ref:image:${nodeId}`, nodeId, severity: 'warning', kind: 'image', ref: img, message: `Picture "${img}" is not in this vault — pick a replacement.` }]
    }
    return []
  }

  async evaluate(io: GraphNodeIO): Promise<GraphNodeResult> {
    const image = String(io.param('image') ?? '')
    if (!image) {
      io.issue('Pick a picture')
      return {}
    }
    const read = mapGenHost()?.readPixels
    if (!read) {
      io.issue('Pictures can only be read with Seven’s window open')
      return {}
    }
    const w = Math.round(numIn(io, 'size', 0, 0))
    const h = Math.round(numIn(io, 'size', 0, 1))
    const own = w <= 0 && h <= 0
    const picture = await read(image, own ? null : { width: Math.max(1, w || h), height: Math.max(1, h || w) }, Math.max(1, Math.round(numIn(io, 'repeat', 1))))
    if (!picture) {
      io.issue('The picture could not be loaded')
      return {}
    }
    const { width, height, data: d } = picture
    const size = width * height
    const parts = [0, 1, 2, 3].map(() => new Float32Array(size))
    const brightness = new Float32Array(size)
    for (let i = 0; i < size; i++) {
      const o = i * 4
      for (let k = 0; k < 4; k++) parts[k][i] = d[o + k] / 255
      brightness[i] = (0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2]) / 255
    }
    return {
      color: numberValue('color', parts.map((values) => gridOf(width, height, values))),
      brightness: fieldValue(width, height, brightness)
    }
  }
}

registerMapNode(new ImageNode())
