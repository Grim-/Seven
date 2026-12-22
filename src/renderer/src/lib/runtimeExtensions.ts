import {
  BrushShapeDef,
  brushShapeRegistry,
  registerBrushShape
} from '@shared/extensions/brushes'
import {
  TilesetResolverDef,
  registerTilesetResolver,
  tilesetResolverRegistry
} from '@shared/extensions/tilesets'
import { clearMapGenOwner, mapGenSdk, type MapGenSdk } from '@shared/extensions/mapGen/sdk'
import {
  mapGenInspectorRegistry,
  registerMapGenInspector,
  type MapGenInspectorDef
} from '../components/maps/generator/inspectors/registry'
import {
  mapGenGraphCheckRegistry,
  registerMapGenGraphCheck,
  type MapGenGraphCheckDef
} from '../components/maps/generator/problems/registry'
import {
  BoardNodeDef,
  boardNodeRegistry,
  registerBoardNode,
  type BoardNodeSpec
} from '@shared/extensions/nodes/registry'
import { registerVfxRecipe, VfxRecipeDef, vfxRecipeRegistry } from '@shared/extensions/vfx/recipes'
import {
  StoryRecipeDef,
  TextStoryRecipeDef,
  registerStoryRecipe
} from '@shared/extensions/storyboards/recipes'
import {
  LogicRecipeDef,
  TextLogicRecipeDef,
  registerLogicRecipe
} from '@shared/extensions/logicBoards/recipes'
import {
  LogicNodeDef,
  logicNodeGroupRegistry,
  logicNodePlacementIssue,
  logicNodeRegistry,
  registerLogicNode,
  registerLogicNodeGroup,
  type LogicNodeGroup
} from '@shared/extensions/logicBoards/nodes'
import {
  CanvasTool,
  canvasToolRegistry,
  registerCanvasTool
} from '../components/canvasEditor/toolRegistry'
import { registerPartExtra } from '../components/game/parts/partExtras'
import {
  VfxBehaviorDef,
  registerParticleBehavior,
  vfxBehaviorRegistry,
  type ParticleBehavior
} from '@shared/vfx/behaviors/registry'
import {
  VfxSpawnShapeDef,
  registerSpawnShape,
  vfxSpawnShapeRegistry,
  type SpawnShape
} from '@shared/vfx/shapes/registry'
import {
  VfxMotionDriverDef,
  registerMotionDriver,
  vfxMotionRegistry,
  type MotionDriver
} from '@shared/vfx/motion/registry'
import { registerVfxNode, vfxNodeRegistry, type VfxNodeSpec } from '@shared/extensions/vfx/nodes'
import { VfxLayerNode } from '@shared/vfx/nodes'
import {
  VfxLayerNodeDef,
  registerLayerFactory,
  vfxLayerRegistry,
  type VfxLayerSpec
} from '../vfx/layers/registry'
import {
  registerVfxSprite,
  vfxSpriteRegistry,
  type VfxSpriteGeneratorDef
} from '../vfx/sprites/registry'
import {
  registerVfxScreenImpact,
  vfxScreenImpactRegistry,
  type VfxScreenImpactDef
} from '../vfx/impacts/registry'
import { VfxTextureCache } from '../vfx/VfxTextureCache'
import { recipeFileId, recipeFileKinds } from '@shared/extensions/recipeFiles'
import '@shared/extensions/mapObjects/recipes'
import { engine } from './ipc'
import { noteFailure } from '../store/problems'

const loadedOwners = new Set<string>()

export interface SevenEditorExtensionSdk extends MapGenSdk {
  ownerId: string
  // Map / Canvas Editor
  BrushShapeDef: typeof BrushShapeDef
  CanvasTool: typeof CanvasTool
  TilesetResolverDef: typeof TilesetResolverDef
  registerBrushShape: (shape: BrushShapeDef) => () => void
  registerCanvasTool: (tool: CanvasTool) => () => void
  registerTilesetResolver: (resolver: TilesetResolverDef) => () => void
  registerMapGenInspector: (def: MapGenInspectorDef) => () => void
  registerMapGenGraphCheck: (def: MapGenGraphCheckDef) => () => void
  registerPartExtra: typeof registerPartExtra
  // Graph / Storyboard Nodes
  BoardNodeDef: typeof BoardNodeDef
  registerGraphNode: (def: BoardNodeSpec) => () => void
  /** Engine-side Storyboard runner hook (no-op in renderer; executed by Engine when loaded from a Module or extension pack). */
  registerRunNode: (kind: string, def: unknown) => () => void
  // VFX Studio (All 7 Particle / Effect Registries)
  VfxBehaviorDef: typeof VfxBehaviorDef
  VfxSpawnShapeDef: typeof VfxSpawnShapeDef
  VfxMotionDriverDef: typeof VfxMotionDriverDef
  VfxLayerDefExt: typeof VfxLayerNodeDef
  VfxLayerNodeDef: typeof VfxLayerNodeDef
  registerVfxLayer: (def: VfxLayerSpec) => () => void
  /** Graph node of a layer kind (its ports and the layer config it writes); `registerVfxLayer` gives its runtime. */
  VfxLayerNode: typeof VfxLayerNode
  registerVfxNode: (def: VfxNodeSpec) => () => void
  registerVfxBehavior: (def: ParticleBehavior) => () => void
  registerVfxSpawnShape: (def: SpawnShape) => () => void
  registerVfxMotionDriver: (def: MotionDriver) => () => void
  registerVfxSprite: (def: VfxSpriteGeneratorDef) => () => void
  registerVfxScreenImpact: (def: VfxScreenImpactDef) => () => void
  /** A ready-made VFX prefab, written as its graph; listed in the VFX Studio's Recipes and played by its id. */
  VfxRecipeDef: typeof VfxRecipeDef
  registerVfxRecipe: (def: VfxRecipeDef) => () => void
  /** Storyboard recipes (`.storyrecipe` DSL or programmatic `StoryRecipeDef`). */
  StoryRecipeDef: typeof StoryRecipeDef
  TextStoryRecipeDef: typeof TextStoryRecipeDef
  registerStoryRecipe: (def: StoryRecipeDef) => () => void
  /** Logic Board recipes (`.logicrecipe` DSL or programmatic `LogicRecipeDef`). */
  LogicRecipeDef: typeof LogicRecipeDef
  TextLogicRecipeDef: typeof TextLogicRecipeDef
  registerLogicRecipe: (def: LogicRecipeDef) => () => void
  /** Typed Logic Board nodes (`logicNodeRegistry`). */
  LogicNodeDef: typeof LogicNodeDef
  registerLogicNode: (def: LogicNodeDef) => () => void
  /** Logic Board node picker groups (a module's nodes name one by `groupId`). */
  registerLogicNodeGroup: (group: LogicNodeGroup) => () => void
}

function makeSdk(ownerId: string): SevenEditorExtensionSdk {
  return {
    ...mapGenSdk(ownerId),
    ownerId,
    BrushShapeDef,
    CanvasTool,
    TilesetResolverDef,
    registerBrushShape: (shape) => registerBrushShape(shape, ownerId),
    registerCanvasTool: (tool) => registerCanvasTool(tool, ownerId),
    registerTilesetResolver: (resolver) => registerTilesetResolver(resolver, ownerId),
    registerMapGenInspector: (def) => registerMapGenInspector(def, ownerId),
    registerMapGenGraphCheck: (def) => registerMapGenGraphCheck(def, ownerId),
    registerPartExtra,
    BoardNodeDef,
    registerGraphNode: (def) => registerBoardNode(def, ownerId),
    registerRunNode: () => () => undefined,
    VfxBehaviorDef,
    VfxSpawnShapeDef,
    VfxMotionDriverDef,
    VfxLayerDefExt: VfxLayerNodeDef,
    VfxLayerNodeDef,
    registerVfxLayer: (def) => registerLayerFactory(def, ownerId),
    VfxLayerNode,
    registerVfxNode: (def) => registerVfxNode(def, ownerId),
    registerVfxBehavior: (def) => registerParticleBehavior(def, ownerId),
    registerVfxSpawnShape: (def) => registerSpawnShape(def, ownerId),
    registerVfxMotionDriver: (def) => registerMotionDriver(def, ownerId),
    registerVfxSprite: (def) => {
      const dispose = registerVfxSprite(def, ownerId)
      VfxTextureCache.invalidateProcedural(def.id)
      return () => {
        dispose()
        VfxTextureCache.invalidateProcedural(def.id)
      }
    },
    registerVfxScreenImpact: (def) => registerVfxScreenImpact(def, ownerId),
    VfxRecipeDef,
    registerVfxRecipe: (def) => registerVfxRecipe(def, ownerId),
    StoryRecipeDef,
    TextStoryRecipeDef,
    registerStoryRecipe: (def) => registerStoryRecipe(def, ownerId),
    LogicRecipeDef,
    TextLogicRecipeDef,
    registerLogicRecipe: (def) => registerLogicRecipe(def, ownerId),
    LogicNodeDef,
    registerLogicNode: (def) => {
      const issue = logicNodePlacementIssue(def)
      if (issue) noteFailure('extensions', `Logic node from "${ownerId}" is listed under no known group`)(new Error(issue))
      return registerLogicNode(def, ownerId)
    },
    registerLogicNodeGroup: (group) => registerLogicNodeGroup(group, ownerId)
  }
}

function clearOwner(ownerId: string): void {
  brushShapeRegistry.unregisterByOwner(ownerId)
  canvasToolRegistry.unregisterByOwner(ownerId)
  tilesetResolverRegistry.unregisterByOwner(ownerId)
  clearMapGenOwner(ownerId)
  mapGenInspectorRegistry.unregisterByOwner(ownerId)
  mapGenGraphCheckRegistry.unregisterByOwner(ownerId)
  boardNodeRegistry.unregisterByOwner(ownerId)
  vfxLayerRegistry.unregisterByOwner(ownerId)
  vfxBehaviorRegistry.unregisterByOwner(ownerId)
  vfxSpawnShapeRegistry.unregisterByOwner(ownerId)
  vfxMotionRegistry.unregisterByOwner(ownerId)
  vfxSpriteRegistry.unregisterByOwner(ownerId)
  vfxScreenImpactRegistry.unregisterByOwner(ownerId)
  vfxRecipeRegistry.unregisterByOwner(ownerId)
  vfxNodeRegistry.unregisterByOwner(ownerId)
  for (const kind of recipeFileKinds.list()) kind.unload(ownerId)
  logicNodeRegistry.unregisterByOwner(ownerId)
  logicNodeGroupRegistry.unregisterByOwner(ownerId)
}

const builtinModuleActivators = new Map<string, Array<(sdk: SevenEditorExtensionSdk) => void>>()
const activeBuiltinModules = new Set<string>()

/**
 * Mirrors `registerModuleKind(moduleId, kind)` so any built-in Seven module can self-register
 * editor tools, brushes, tileset resolvers, etc. that automatically turn ON/OFF with that module.
 */
export function registerModuleEditorExtension(
  moduleId: string,
  activate: (sdk: SevenEditorExtensionSdk) => void
): void {
  const list = builtinModuleActivators.get(moduleId) ?? []
  list.push(activate)
  builtinModuleActivators.set(moduleId, list)
}

export function syncBuiltinModuleExtensions(enabledModuleIds: ReadonlySet<string>): void {
  for (const [moduleId, activators] of builtinModuleActivators.entries()) {
    const ownerId = `builtin-module:${moduleId}`
    const wanted = enabledModuleIds.has(moduleId)
    const isLive = activeBuiltinModules.has(moduleId)
    if (wanted === isLive) continue
    if (wanted) {
      const sdk = makeSdk(ownerId)
      for (const fn of activators) fn(sdk)
      activeBuiltinModules.add(moduleId)
    } else {
      clearOwner(ownerId)
      activeBuiltinModules.delete(moduleId)
    }
  }
}

/**
 * Loads (or hot-reloads) all runtime editor extensions from enabled Seven Modules (`module.json` -> `editorExtensions`)
 * and standalone `<SEVEN_HOME>/extensions/` packs.
 */
export async function loadRuntimeExtensions(): Promise<number> {
  for (const owner of loadedOwners) clearOwner(owner)
  loadedOwners.clear()

  let extensions
  try {
    extensions = await engine('extensions.list')
  } catch (err) {
    noteFailure('extensions', 'Could not discover runtime editor extensions')(err)
    return 0
  }

  let loadedCount = 0
  for (const ext of extensions) {
    const ownerId = `ext:${ext.manifest.id}`
    const sdk = makeSdk(ownerId)
    let activatedAny = false

    for (const mod of ext.modules) {
      const recipeKind = recipeFileKinds.get(mod.kind)
      if (recipeKind) {
        try {
          recipeKind.load(mod.code, recipeFileId(mod.file, recipeKind.suffix), ownerId)
          activatedAny = true
        } catch (err) {
          noteFailure('extensions', `Failed to load ${recipeKind.what.toLowerCase()} "${ext.manifest.name}" (${mod.file})`)(err)
        }
        continue
      }
      const blob = new Blob([mod.code], { type: 'text/javascript' })
      const url = URL.createObjectURL(blob)
      try {
        const ns = (await import(/* @vite-ignore */ url)) as { activate?: (s: SevenEditorExtensionSdk) => void | Promise<void> }
        if (typeof ns.activate === 'function') {
          await ns.activate(sdk)
          activatedAny = true
        }
      } catch (err) {
        noteFailure('extensions', `Failed to load extension "${ext.manifest.name}" (${mod.file})`)(err)
      } finally {
        URL.revokeObjectURL(url)
      }
    }

    // Tracked even when a file failed half-way, so what it did register is cleared on the next load.
    loadedOwners.add(ownerId)
    if (activatedAny) loadedCount++
  }
  return loadedCount
}
