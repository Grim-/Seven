import { gridOf, imageIdOf, inlineKey, numberValue, partOfIo, SIZE_PORT, type MapInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode, type MapRefIssue } from '@shared/extensions/mapGen/nodes'
import { mapGenHost } from '../../host'
import { fieldValue, numIn, SIZE_INPUT } from '../io'
import { FloatPort, ImagePort, IntPort, Vec2Port, colorFieldPort } from '../ports'

export const IMAGE_NODE = 'image_field'
/** The input holding the picture it reads. */
export const IMAGE_PORT = 'image'

export class ImageNode extends MapNodeDef {
  readonly id = IMAGE_NODE
  readonly label = 'Image'
  readonly group = 'Inputs & Values'
  readonly order = 12
  readonly description =
    'A picture as values, stretched over the whole map, or at the Size you set from the map’s top-left: custom noise, painted shapes, height maps. Cells past its edge are 0 (Alpha 0).'
  readonly inputs: readonly MapInputSpec[] = [
    new ImagePort(IMAGE_PORT, 'Picture', { hint: 'The picture it reads: pick one here, or wire in an Image Value or an image property' }),
    new Vec2Port(SIZE_PORT, 'Size', { hint: 'Cells wide × high. It follows the graph’s size until you set another.', optional: true, placeholderIn: SIZE_INPUT.placeholderIn, span: { min: 0, max: 4096, step: 1 } }),
    new IntPort('repeat', 'Tile', { hint: 'How many times the picture repeats within Size', default: 1, span: { min: 1, max: 16, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    colorFieldPort(),
    new FloatPort('brightness', 'Brightness', { hint: '0 black – 1 white' })
  ]
  readonly look: GraphNodeLook = { picture: 'color' }
  /** Laid over the map until it is given a Size: then it is a grid of its own. */
  placed(params: Record<string, unknown>, wired: (port: string) => boolean): boolean {
    const size = params[inlineKey(SIZE_PORT)]
    return !wired(SIZE_PORT) && !(Array.isArray(size) && size.some((side) => Number(side) > 0))
  }
  /** Reads its picture's pixels from the window. */
  readonly needsHost = () => true

  validateRefs(nodeId: string, params: Record<string, unknown>, wired: (port: string) => boolean, hasAsset?: (id: string) => boolean): MapRefIssue[] {
    if (wired(IMAGE_PORT)) return []
    const img = String(params[inlineKey(IMAGE_PORT)] ?? '').trim()
    if (!img) {
      return [{ key: `ref:image:${nodeId}`, nodeId, severity: 'warning', kind: 'image', ref: '', message: 'Pick a picture on this Image node.' }]
    }
    if (hasAsset && !hasAsset(img)) {
      return [{ key: `ref:image:${nodeId}`, nodeId, severity: 'warning', kind: 'image', ref: img, message: `Picture "${img}" is not in this vault — pick a replacement.` }]
    }
    return []
  }

  async evaluate(io: GraphNodeIO): Promise<GraphNodeResult> {
    const given = io.input(IMAGE_PORT)
    const image = imageIdOf(given)
    if (!image) {
      // With nothing at all on the input, the run has already said it needs one.
      if (given) io.issue('Pick a picture')
      return {}
    }
    const read = mapGenHost()?.readPixels
    if (!read) {
      io.issue('Pictures can only be read with Seven’s window open')
      return {}
    }
    const w = Math.round(numIn(io, SIZE_PORT, 0, 0))
    const h = Math.round(numIn(io, SIZE_PORT, 0, 1))
    const repeat = Math.max(1, Math.round(numIn(io, 'repeat', 1)))
    // With no Size it covers the whole map (already a draft's size in a draft), and only the part worked out is read.
    const picture =
      w <= 0 && h <= 0
        ? await read(image, io.extent, repeat, undefined, partOfIo(io))
        : await read(image, { width: Math.max(1, w || h), height: Math.max(1, h || w) }, repeat, io.env.maxSide)
    if (!picture) {
      io.issue('The picture could not be loaded')
      return {}
    }
    const { width, height, data: d } = picture
    const full =
      picture.fullWidth && picture.fullHeight && (picture.fullWidth !== width || picture.fullHeight !== height)
        ? { width: picture.fullWidth, height: picture.fullHeight }
        : undefined
    const size = width * height
    const parts = [0, 1, 2, 3].map(() => new Float32Array(size))
    const brightness = new Float32Array(size)
    for (let i = 0; i < size; i++) {
      const o = i * 4
      for (let k = 0; k < 4; k++) parts[k][i] = d[o + k] / 255
      brightness[i] = (0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2]) / 255
    }
    return {
      color: numberValue('color', parts.map((values) => gridOf(width, height, values, full))),
      brightness: full ? numberValue('float', [gridOf(width, height, brightness, full)]) : fieldValue(width, height, brightness)
    }
  }
}

registerMapNode(new ImageNode())
