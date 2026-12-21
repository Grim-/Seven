import type { ExtensionParamField } from '../paramSchema'
import { ExtensionRegistry } from '../registry'
import type { BoardTone } from '../nodes/registry'
import type {
  GraphEnv,
  GraphNodeIOBase,
  GraphNodeResult,
  GraphNodeSpec,
  GraphValue,
  MapInputSpec,
  MapOutputSpec,
  PortType
} from '../../graphTypes'

/** Services provided by either the live Engine runtime or the side-effect-free Dry-Run Test Bench. */
export interface LogicRuntimeServices {
  getPlayer(): GraphValue
  getParty(): GraphValue
  getEntitiesInRadius(mapRef: string, center: [number, number], radius: number): GraphValue
  getEntityInfo(entityId: string): { id: string; name: string; position: [number, number]; hp: number; maxHp: number }
  hasComponent(entityId: string, component: string): boolean
  hasItem(entityId: string, itemId: string): boolean
  getStat(entityId: string, stat: string): number
  getFlag(key: string): string | number | boolean | undefined
  setFlag(key: string, value: string | number | boolean | undefined): void
  getFactionStanding(factionId: string): { power: number; stance: string }
  getWorldTime(): { dayPhase: string; weather: string; minutes: number }
  dealDamage(targetId: string, amount: number, damageType: string): { dealt: number; summary: string }
  heal(targetId: string, amount: number): { healed: number; summary: string }
  modifyBuff(targetId: string, buffId: string, action: string, stacks: number, rounds: number): string
  modifyInventory(targetId: string, itemId: string, count: number, action: string): string
  rollLoot(targetId: string, tableId: string): string
  moveEntity(targetId: string, mapRef: string, position: [number, number]): string
  startCombat(targetId: string, creatureId: string): string
  startArenaBattle(args: {
    nodeId: string
    enemies?: string[]
    creatureId?: string
    count: number
    arenaRecipe: string
    seed?: number
    floor?: number
    title?: string
  }): { ok: boolean; summary: string; dryRun?: boolean }
  runMapGraph(args: {
    targetMap: string
    graphId: string
    biomeOverride?: string
    weatherOverride?: string
    seed?: number
  }): { ok: boolean; summary: string }
  setMapWeather(targetMap: string, weather: string, mood: string, intensity: number, vfxPrefab?: string): string
  toggleMapLayer(targetMap: string, layerId: string, visible: boolean): string
  controlSpawner(targetMap: string, spawnerId: string, action: string): string
  spawnEntity(targetMap: string, position: [number, number], creatureId: string, count: number): { ids: string[]; summary: string }
  factionShift(factionId: string, powerDelta: number, stance: string, notice: string): string
  advanceClock(minutes: number): string
  logAlmanac(text: string): string
  playVfx(targetMap: string, position: [number, number], prefab: string, intensity: number): string
  emitSignal(signal: string, payload: string): string
  callLogicBoard(boardId: string, inputs: Record<string, GraphValue>): string
  invokeStoryboard(storyboardId: string): string
  openShop(args: { title: string; shopKey: string; tableId: string; buyRate: number; sellRate: number }): string
  openRest(args: { title: string; mode: 'short' | 'long'; fullRestore: boolean }): string
  skillCheck(targetId: string, checkId: string, dc: number): { passed: boolean; total: number; summary: string }
}

/** Runtime context carried through a Logic Board execution. */
export interface LogicGraphEnv extends GraphEnv {
  worldId: string
  activeMapRef: string
  triggererId: string
  sourceId: string
  position: [number, number]
  signal: string
  boardInputs: Record<string, GraphValue>
  services: LogicRuntimeServices
  /** Deterministic PRNG helper for random/dice nodes. */
  random(): number
}

export interface LogicNodeIO extends GraphNodeIOBase<LogicGraphEnv> {
  /** Pushes an execution pulse out of `portId` (e.g. `next`, `true`, `false`, `loop`, `done`). */
  fire(portId: string, extraOutputs?: GraphNodeResult): void
  /** Records a human-readable execution trace line for the Dry-Run Test Bench. */
  note(summary: string, status?: 'pass' | 'fail' | 'info'): void
}

/**
 * Base class for all typed Logic Board nodes (`logicNodeRegistry`).
 * Implements Seven's shared `GraphNodeSpec` so Logic Boards plug directly into
 * `useGraphDocEditor`, `NodeGraphEditor`, `GraphCanvasSlate`, and `InlinePortEditor`.
 */
export abstract class LogicNodeDef implements GraphNodeSpec<LogicNodeIO> {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly group: string
  readonly subgroup?: string
  readonly badge?: string
  readonly icon?: string
  readonly tone: BoardTone = 'cyan'
  abstract readonly description: string
  readonly isEntry?: boolean
  readonly order?: number
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = []
  readonly params?: readonly ExtensionParamField[]

  inputsFor?(_params: Record<string, unknown>): readonly MapInputSpec[]
  outputsFor?(_params: Record<string, unknown>): readonly MapOutputSpec[]
  paramsFor?(_params: Record<string, unknown>): readonly ExtensionParamField[]
  outputTypes?(
    _inputs: Readonly<Record<string, PortType | null>>,
    _params: Record<string, unknown>
  ): Partial<Record<string, PortType>>

  /** Evaluates pure data outputs (pull-based, memoized per exec step). */
  evaluateData?(_io: LogicNodeIO): GraphNodeResult

  /** Executes when an `exec` event pulse arrives on an event input port. */
  execute?(_io: LogicNodeIO, _inPort: string): void

  /** Standard `GraphNodeSpec.evaluate` adapter for pull-only evaluation. */
  evaluate(io: LogicNodeIO): GraphNodeResult {
    return this.evaluateData ? this.evaluateData(io) : {}
  }
}

// Concise, strongly-typed port builders for LogicNodeDef subclasses
export const execIn = (id = 'exec', label = 'Exec', hint?: string): MapInputSpec => ({
  id,
  label,
  type: { type: 'trigger' },
  optional: true,
  wireOnly: true,
  ...(hint ? { hint } : {})
})

export const execOut = (id = 'next', label = 'Next', hint?: string): MapOutputSpec => ({
  id,
  label,
  type: { type: 'trigger' },
  ...(hint ? { hint } : {})
})

export const dataIn = (
  id: string,
  label: string,
  type: string,
  opts?: Omit<MapInputSpec, 'id' | 'label' | 'type'>
): MapInputSpec => ({
  id,
  label,
  type: { type },
  ...opts
})

export const dataOut = (id: string, label: string, type: string, hint?: string): MapOutputSpec => ({
  id,
  label,
  type: { type },
  ...(hint ? { hint } : {})
})

export const logicNodeRegistry = new ExtensionRegistry<LogicNodeDef>('logicNodes')

export function registerLogicNode(def: LogicNodeDef, owner?: string): () => void {
  return logicNodeRegistry.register(def, owner ?? null)
}
