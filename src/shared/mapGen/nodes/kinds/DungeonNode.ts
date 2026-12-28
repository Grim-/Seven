import { bindBiome, type GraphNodeIO, type GraphNodeLook, type GraphNodePasses, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import { MAP_INPUT, SIZE_INPUT, placedUnlessSized, boolIn, identityIn, identityOf, intIn, numIn, pickIn, rangeIn } from '../io'
import { MapPort } from '../ports'
import { archetypePasses, type ArchetypePlan } from './archetypePasses'

/** The node of one dungeon archetype: rooms and layout as inputs, the dungeon as a Map. */
export class DungeonNode extends MapPassesNodeDef {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly order: number
  readonly group = 'Map Generators'
  readonly seeded = true
  readonly inputs: readonly MapInputSpec[] = [
    MAP_INPUT,
    SIZE_INPUT,
    identityIn('biome', 'Biome', 'Biome or Tile of the dungeon', 'stone_dungeon'),
    rangeIn('roomamount', 'Main Rooms', [6, 12], { min: 2, max: 40, step: 1 }, 'Rooms'),
    rangeIn('sideroomcount', 'Side Rooms', [2, 8], { min: 0, max: 30, step: 1 }, 'Rooms'),
    { ...rangeIn('roomsize', 'Room Size', [5, 11], { min: 3, max: 24, step: 1 }, 'Rooms'), hint: 'Smallest and largest room side, in tiles.' },
    intIn('mapmargin', 'Map Margin', 3, { min: 1, max: 16, step: 1 }, undefined, 'Layout'),
    rangeIn('branchingchance', 'Branching', [0.3, 0.65], { min: 0, max: 1, step: 0.05 }, 'Layout'),
    boolIn('allowhiddensidepaths', 'Allow Hidden Rooms', true, undefined, 'Layout')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('dungeon', 'Map', { hint: 'Dungeon map' })]
  readonly placed = placedUnlessSized
  readonly look: GraphNodeLook = { picture: 'dungeon' }

  constructor(
    private readonly archetype: MapGeneratorArchetype,
    index: number
  ) {
    super()
    this.id = `dungeon_${archetype.id.replace(/^dungeon:/, '')}`
    this.label = archetype.label
    this.order = 20 + index
    this.description = `${archetype.description} Gives the Map (floor, rooms and corridors as ID grids); unfold it for each.`
  }

  /** Lays the dungeon out once over all of the map (holding only its floor), then draws each part from that layout. */
  readonly passes: GraphNodePasses<GraphNodeIO, ArchetypePlan> = archetypePasses(
    () => this.archetype,
    (io) => {
      const pair = (id: string, def: [number, number]) => [numIn(io, id, def[0], 0), numIn(io, id, def[1], 1)]
      return {
        roomamount: pair('roomamount', [6, 12]),
        sideroomcount: pair('sideroomcount', [2, 8]),
        roomsize: pair('roomsize', [5, 11]),
        mapmargin: Math.round(numIn(io, 'mapmargin', 3)),
        branchingchance: pickIn(io, 'branchingchance', 0.45),
        allowhiddensidepaths: numIn(io, 'allowhiddensidepaths', 1) > 0
      }
    },
    (io, map) => {
      const biome = identityOf(io, 'biome')
      return { dungeon: { kind: 'map', map: biome ? bindBiome(map, biome) : map } }
    }
  )
}
