import { gridOf, numberValue, partOfIo, type GraphNodeIO, type GraphNodePasses, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldValue, numIn } from '../io'
import { ColorPort, FloatPort, IntPort, colorFieldPort } from '../ports'
import { clarifyPart, clarifySettings, gatherKey, gatherPalette, type ClarifyGathered, type ClarifySettings } from '../spriteClarify'

export class SpriteClarifierNode extends MapPassesNodeDef {
  readonly id = 'mod_sprite_clarifier'
  readonly label = 'Sprite Clarifier'
  readonly group = 'Mask & Shape Ops'
  readonly order = 290
  readonly description = 'Sharpens, keys, preserves thin details, and splits a character image into clean map-ready masks.'

  readonly inputs: readonly MapInputSpec[] = [
    colorFieldPort({ wireOnly: true }),
    new IntPort('colors', 'Palette Colors', { default: 6, span: { min: 2, max: 16, step: 1 }, hint: 'Number of distinct colors to snap the character into.' }),
    new FloatPort('clarity', 'Clarity', { default: 0.55, hint: 'Sharpens small details like eyes and boosts color separation before quantizing.' }),
    new FloatPort('preserveThin', 'Thin Strands', { default: 0.8, hint: 'Rescues faint strokes and bridges 1-cell gaps on halos, blades, and thin edges.' }),
    new FloatPort('bgTolerance', 'Key Background', { default: 0.14, hint: 'Flood-removes solid corner backgrounds (0 disables auto-keying; alpha still works).' }),
    new FloatPort('outline', 'Outline', { default: 1, hint: 'Darkens a 1-cell border around the character in the Color output.' }),
    new FloatPort('inkThreshold', 'Ink Detail', { default: 0.28, section: 'Settings', hint: 'Sensitivity for extracting dark internal features like eyes and lineart.' }),
    new FloatPort('despeckle', 'Despeckle', { default: 0.35, section: 'Settings', hint: 'Removes isolated low-contrast 1-cell noise while keeping sharp features.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new ColorPort('color', 'Color', { hint: 'The clarified character: crisp, palette-snapped and outlined, a colour on each cell.' }),
    new FloatPort('silhouette', 'Silhouette', { hint: 'Clean foreground mask of the character.' }),
    new FloatPort('highlights', 'Highlights', { hint: 'Brightest character regions (wings, hair, halos, light armor).' }),
    new FloatPort('midtones', 'Midtones', { hint: 'Mid-value character regions (capes, tunics, skin, armor).' }),
    new FloatPort('shadows', 'Shadows', { hint: 'Darkest character regions (boots, leather, deep folds).' }),
    new FloatPort('ink', 'Ink & Features', { hint: 'Mask of outlines and dark internal details like eyes and seams.' }),
    new FloatPort('outline', 'Outline', { hint: '1-cell border mask around the character.' }),
    new FloatPort('paletteId', 'Palette ID', { hint: 'Clean 0–1 color band ID sorted dark to light for custom biome splits.' }),
  ]

  private settings(io: GraphNodeIO): ClarifySettings {
    return clarifySettings((id, fallback) => numIn(io, id, fallback))
  }

  /**
   * Keys the background from the picture's edges and fits its palette over all of it, gathered a chunk at a time; the
   * rest reads a few cells around the part.
   */
  readonly passes: GraphNodePasses<GraphNodeIO, ClarifyGathered | null> = {
    gather: async (io, read) => {
      const src = io.input('color')
      if (src?.kind !== 'number' || src.lanes.length === 0) return null
      const s = this.settings(io)
      const key = await gatherKey(read, io.extent, s)
      return { ...key, palette: await gatherPalette(read, io.extent, s, key) }
    },
    give: async (io, gathered, read) => {
      if (!gathered) {
        io.issue('Wire a Color field (such as an Image node) into Color.')
        return {}
      }
      const out = await clarifyPart(read, partOfIo(io), io.extent, this.settings(io), gathered)
      const field = (values: Float32Array) => fieldValue(io.width, io.height, values)
      return {
        color: numberValue('color', out.color.map((values) => gridOf(io.width, io.height, values))),
        silhouette: field(out.silhouette),
        highlights: field(out.highlights),
        midtones: field(out.midtones),
        shadows: field(out.shadows),
        ink: field(out.ink),
        outline: field(out.outline),
        paletteId: field(out.paletteId)
      }
    }
  }
}

registerMapNode(new SpriteClarifierNode())
