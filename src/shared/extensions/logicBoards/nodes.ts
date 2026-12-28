import type { DestinationRecord } from '../../game/crossing/Destination'
import type { ExtensionParamField } from '../paramSchema'
import { ExtensionRegistry } from '../registry'
import type { BoardTone } from '../nodes/registry'
import type {
  GraphDoc,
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
  /** Who stands within `radius` tiles of `center` in one map layer of a map (`layer` empty: the map's only one). */
  getEntitiesInRadius(mapRef: string, layer: string, center: [number, number], radius: number): GraphValue
  getEntityInfo(entityId: string): { id: string; name: string; position: [number, number]; hp: number; maxHp: number }
  hasComponent(entityId: string, component: string): boolean
  hasItem(entityId: string, itemId: string): boolean
  /** The tags a wired thing carries (a character, an Item, a World…); null when its kind has no tags. */
  tagsOf(thing: GraphValue): string[] | null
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
  /** Moves someone to a tile of one map layer of a map (`layer` empty: the map's only one, else the one they are in). */
  moveEntity(targetId: string, mapRef: string, layer: string, position: [number, number]): { ok: boolean; summary: string }
  /** Sends someone to a destination, as walking through a door would: anything listening may hold, change or refuse it. */
  sendTo(targetId: string, to: DestinationRecord): { ok: boolean; summary: string }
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
    /** The map layer generated into; empty: the one the map reference names, else the map's only one. */
    layer: string
    graphId: string
    biomeOverride?: string
    weatherOverride?: string
    seed?: number
    inputs?: Record<string, GraphValue>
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

/** Finds a Logic Board by id among the boards a graph can call: its properties are all a node needs of it. */
export type LogicBoardFinder = (id: string) => Pick<GraphDoc, 'properties'> | null

/**
 * Base class for all typed Logic Board nodes (`logicNodeRegistry`).
 * Implements Seven's shared `GraphNodeSpec` so Logic Boards plug directly into
 * `useGraphDocEditor`, `NodeGraphEditor`, `GraphCanvasSlate`, and `InlinePortEditor`.
 */
export abstract class LogicNodeDef implements GraphNodeSpec<LogicNodeIO> {
  abstract readonly id: string
  abstract readonly label: string
  /** Registered `logicNodeGroupRegistry` id the node is listed under. */
  abstract readonly groupId: string
  /** Id of one of its group's subgroups. */
  readonly subgroupId?: string
  readonly badge?: string
  readonly icon?: string
  readonly tone: BoardTone = 'cyan'
  abstract readonly description: string
  readonly isEntry?: boolean
  readonly order?: number
  readonly inputs: readonly MapInputSpec[] = []
  readonly outputs: readonly MapOutputSpec[] = []
  readonly params?: readonly ExtensionParamField[]
  /** A Value node: the type of the value it holds. */
  readonly valueType?: string

  /** This node as it is where these boards can be called (a node running another board shows that board's properties). */
  amongBoards?(_find: LogicBoardFinder): LogicNodeDef
  /** A Value node: the value it holds with these settings, as its type's control stores it. */
  heldValue?(_params: Record<string, unknown>): unknown
  /** The node's title in `graph` when it has its own. */
  titleFor?(_params: Record<string, unknown>, _graph?: GraphDoc): string | undefined
  inputsFor?(_params: Record<string, unknown>): readonly MapInputSpec[]
  outputsFor?(_params: Record<string, unknown>): readonly MapOutputSpec[]
  paramsFor?(_params: Record<string, unknown>): readonly ExtensionParamField[]
  outputTypes?(
    _inputs: Readonly<Record<string, PortType | null>>,
    _params: Record<string, unknown>
  ): Partial<Record<string, PortType>>

  get group(): string {
    return logicNodeGroupRegistry.get(this.groupId)?.label ?? this.groupId
  }

  get groupOrder(): number | undefined {
    return logicNodeGroupRegistry.get(this.groupId)?.order
  }

  get subgroup(): string | undefined {
    if (!this.subgroupId) return undefined
    return logicNodeGroupRegistry.get(this.groupId)?.subgroups.find((s) => s.id === this.subgroupId)?.label ?? this.subgroupId
  }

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
export const execIn = (id = 'exec', label = 'Run', hint = 'Runs this step when triggered'): MapInputSpec => ({
  id,
  label,
  type: { type: 'trigger' },
  optional: true,
  wireOnly: true,
  ...(hint ? { hint } : {})
})

export const execOut = (
  id = 'next',
  label = 'Then',
  hint = 'Runs the next connected step',
  opts?: { ordered?: boolean; addStepLabel?: string }
): MapOutputSpec => ({
  id,
  label,
  type: { type: 'trigger' },
  ...(hint ? { hint } : {}),
  ...(opts?.ordered ? { ordered: true } : {}),
  ...(opts?.addStepLabel ? { addStepLabel: opts.addStepLabel } : {})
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

/** A Logic Board node picker group: its label, place in the menu and subgroups. */
export interface LogicNodeGroup {
  readonly id: string
  readonly label: string
  readonly order: number
  readonly subgroups: readonly { id: string; label: string }[]
}

export const logicNodeGroupRegistry = new ExtensionRegistry<LogicNodeGroup>('logicNodeGroups')

export function registerLogicNodeGroup(group: LogicNodeGroup, owner?: string): () => void {
  return logicNodeGroupRegistry.register(group, owner ?? null)
}

/** Why a node's group or subgroup isn't registered, or null when it is. */
export function logicNodePlacementIssue(def: LogicNodeDef): string | null {
  const group = logicNodeGroupRegistry.get(def.groupId)
  if (!group) return `Logic node "${def.id}" names unknown group "${def.groupId}"`
  if (def.subgroupId && !group.subgroups.some((s) => s.id === def.subgroupId)) {
    return `Logic node "${def.id}" names unknown subgroup "${def.subgroupId}" in group "${def.groupId}"`
  }
  return null
}

export const logicNodeRegistry = new ExtensionRegistry<LogicNodeDef>('logicNodes')

/** The Logic Board nodes as they are where the boards `find` finds can be called. */
export const logicNodesAmong = (find: LogicBoardFinder) => ({
  get(kind: string): LogicNodeDef | undefined {
    const def = logicNodeRegistry.get(kind)
    return def?.amongBoards?.(find) ?? def
  }
})

export function registerLogicNode(def: LogicNodeDef, owner?: string): () => void {
  return logicNodeRegistry.register(def, owner ?? null)
}
