import type { GraphNodeDef } from '@shared/graphTypes'
import { DistanceNodeDef } from '@shared/mapGen/nodes/kinds/DistanceNodeDef'
import { FloodNodeDef } from '@shared/mapGen/nodes/kinds/FloodNodeDef'
import { MathNodeDef } from '@shared/mapGen/nodes/kinds/MathNodeDef'
import { ReduceNodeDef } from '@shared/mapGen/nodes/kinds/ReduceNodeDef'
import { ShapeOpNodeDef } from '@shared/mapGen/nodes/kinds/ShapeOpNodeDef'
import { StampNodeDef } from '@shared/mapGen/nodes/kinds/StampNodeDef'
import { ValueNodeDef } from '@shared/mapGen/nodes/kinds/ValueNodeDef'
import { mapGenBiomeRegistry, mapGenMaterialRegistry, registerMapGenBiome, registerMapGenMaterial, type MapGenBiomeDef, type MapGenMaterialDef } from './materials'
import { MapNodeDef, mapNodeRegistry, registerMapNode } from './nodes'
import { MapRecipeDef, mapRecipeRegistry, registerMapRecipe } from './recipes'
import { mapGeneratorRegistry, registerMapGenerator, type MapGeneratorArchetype } from './registry'

/**
 * What an extension gets for the map generator, in the window and in the engine alike: the node and recipe
 * base classes to extend (one class per file, as Seven's own in `src/shared/mapGen/nodes/defs/` and
 * `src/shared/mapGen/recipes/`), and registration owned by the extension so reloading it removes them.
 */
export function mapGenSdk(ownerId: string) {
  return {
    MapNodeDef,
    MathNodeDef,
    ValueNodeDef,
    ReduceNodeDef,
    DistanceNodeDef,
    ShapeOpNodeDef,
    StampNodeDef,
    FloodNodeDef,
    MapRecipeDef,
    registerMapGenerator: (archetype: MapGeneratorArchetype) => registerMapGenerator(archetype, ownerId),
    registerMapGenNode: (def: GraphNodeDef) => registerMapNode(def, ownerId),
    registerMapRecipe: (def: MapRecipeDef) => registerMapRecipe(def, ownerId),
    registerMapGenMaterial: (def: MapGenMaterialDef) => registerMapGenMaterial(def, ownerId),
    registerMapGenBiome: (def: MapGenBiomeDef) => registerMapGenBiome(def, ownerId)
  }
}

export type MapGenSdk = ReturnType<typeof mapGenSdk>

/** Removes everything an extension registered through `mapGenSdk`. */
export function clearMapGenOwner(ownerId: string): void {
  mapGeneratorRegistry.unregisterByOwner(ownerId)
  mapNodeRegistry.unregisterByOwner(ownerId)
  mapRecipeRegistry.unregisterByOwner(ownerId)
  mapGenMaterialRegistry.unregisterByOwner(ownerId)
  mapGenBiomeRegistry.unregisterByOwner(ownerId)
}
