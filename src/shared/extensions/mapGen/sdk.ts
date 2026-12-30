import type { MapNodeSpec } from '@shared/graphTypes'
import { DistanceNodeDef } from '@shared/mapGen/nodes/kinds/DistanceNodeDef'
import { FloodNodeDef } from '@shared/mapGen/nodes/kinds/FloodNodeDef'
import { MathNodeDef } from '@shared/mapGen/nodes/kinds/MathNodeDef'
import { ReduceNodeDef } from '@shared/mapGen/nodes/kinds/ReduceNodeDef'
import { ShapeOpNodeDef } from '@shared/mapGen/nodes/kinds/ShapeOpNodeDef'
import { StampNodeDef } from '@shared/mapGen/nodes/kinds/StampNodeDef'
import { ValueNodeDef } from '@shared/mapGen/nodes/kinds/ValueNodeDef'
import {
  AnyPort,
  BiomePort,
  BoolPort,
  ColorPort,
  FloatPort,
  ImagePort,
  IntPort,
  MapPort,
  NodePort,
  OperandPort,
  PolyPort,
  RangePort,
  RegisteredPort,
  TilePort,
  Vec2Port
} from '@shared/mapGen/nodes/ports'
import { mapGenBiomeRegistry, mapGenMaterialRegistry, registerMapGenBiome, registerMapGenMaterial, type MapGenBiomeDef, type MapGenMaterialDef } from './materials'
import { MapNodeDef, mapNodeRegistry, registerMapNode } from './nodes'
import { mapRecipeRegistry, registerMapRecipe, type MapRecipeDef } from './recipes'
import { mapGeneratorRegistry, registerMapGenerator, type MapGeneratorArchetype } from './registry'
import { bakedLayer, bakeStepRegistry, changeBakedLayer, registerBakeStep, type BakeStep } from '@shared/mapBake/registry'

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
    NodePort,
    FloatPort,
    IntPort,
    BoolPort,
    Vec2Port,
    RangePort,
    ColorPort,
    ImagePort,
    TilePort,
    BiomePort,
    MapPort,
    PolyPort,
    OperandPort,
    AnyPort,
    RegisteredPort,
    registerMapGenerator: (archetype: MapGeneratorArchetype) => registerMapGenerator(archetype, ownerId),
    registerMapGenNode: (def: MapNodeSpec) => registerMapNode(def, ownerId),
    registerMapRecipe: (def: MapRecipeDef | string) => registerMapRecipe(def, ownerId),
    registerMapGenMaterial: (def: MapGenMaterialDef) => registerMapGenMaterial(def, ownerId),
    registerMapGenBiome: (def: MapGenBiomeDef) => registerMapGenBiome(def, ownerId),
    /** A step of baking a map, run wherever maps are baked; its order comes from what it reads and makes. */
    registerBakeStep: (step: BakeStep) => registerBakeStep(step, ownerId),
    bakedLayer,
    changeBakedLayer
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
  bakeStepRegistry.unregisterByOwner(ownerId)
}
