import { bindBiome, type GraphNodeIO, type GraphNodeLook, type GraphNodePasses, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { archetypeNodeConfig, archetypeNodeFields } from '@shared/extensions/mapGen/archetypeFields'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import { MAP_INPUT, SIZE_INPUT, placedUnlessSized, identityIn, identityOf, numIn } from '../io'
import { MapPort } from '../ports'
import { archetypePasses, type ArchetypePlan } from './archetypePasses'

/** The node of one overworld land shaper archetype: its fields as inputs, the land it shapes as a Map. */
export class LandShaperNode extends MapPassesNodeDef {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly order: number
  readonly group = 'Map Generators'
  readonly seeded = true
  readonly inputs: readonly MapInputSpec[]
  readonly params: readonly ExtensionParamField[]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('terrain', 'Map', { hint: 'A world map.' })]
  readonly placed = placedUnlessSized
  readonly look: GraphNodeLook = { picture: 'terrain' }
  private readonly fields: ReturnType<typeof archetypeNodeFields>

  constructor(
    private readonly archetype: MapGeneratorArchetype,
    index: number
  ) {
    super()
    this.fields = archetypeNodeFields(archetype)
    this.id = `shaper_${archetype.id.replace(/^overworld:/, '').replace(/[^a-z0-9_]/gi, '_')}`
    this.label = archetype.label
    this.order = 10 + index
    this.description = `${archetype.description} Gives the land only (a Map with its land and coast); wire Coast & Edge Pass, Elevation, Carve Path and Climate after it for the rest.`
    this.inputs = [MAP_INPUT, SIZE_INPUT, identityIn('biome', 'Biome', 'Biome or Tile of the land', 'temperate'), ...this.fields.inputs]
    this.params = this.fields.params
  }

  /** Shapes the land once over all of the map, a chunk at a time, then draws each part from it. */
  readonly passes: GraphNodePasses<GraphNodeIO, ArchetypePlan> = archetypePasses(
    () => this.archetype,
    (io) => {
      const settings = Object.fromEntries(this.fields.params.map((p) => [p.id, io.param(p.id)]))
      return archetypeNodeConfig(this.archetype, settings, (id, lane) => (io.input(id) ? numIn(io, id, 0, lane) : null))
    },
    (io, map) => {
      const biome = identityOf(io, 'biome')
      return { terrain: { kind: 'map', map: biome ? bindBiome(map, biome) : map } }
    }
  )
}
