import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, wires } from '../recipeParts'

export class IslandFromImageRecipe extends MapRecipeDef {
  readonly id = 'builtin:basic:image-island'
  readonly name = 'Island from Image'
  readonly category = 'Basic'
  readonly order = 11
  readonly description =
    'An island in the exact shape of a picture: the whole map takes a Biome, then the picture’s Alpha becomes its land (opaque is land, clear is sea) and the coast follows it. Pick the picture on the Image node; its Size fits the whole picture to the map. For a picture without transparency, wire Brightness instead.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_all', 'value_float', 340, 420, { value: 1 }),
      node('n_biome', 'value_biome', 340, 600, { value: 'temperate' }),
      node('n_paint', 'apply_mask', 640, 180),
      node('n_image', 'image_field', 640, 520, { size: [64, 64] }),
      node('n_coast', 'coast_pass', 940, 180, { roughness: [0, 0], minIsland: [0, 0] }),
      output(1240, 180, 'Island')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_paint.in',
      'n_all.value → n_paint.mask',
      'n_biome.value → n_paint.fill',
      'n_paint.out → n_coast.terrain',
      'n_image.color.a → n_coast.terrain.land',
      'n_coast.terrain → n_out.map'
    )
  }
}

registerMapRecipe(new IslandFromImageRecipe())
