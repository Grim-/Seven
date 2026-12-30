import type { EffectResult } from '../../effects'
import type { ConditionDef } from '../../game/core/conditions'
import type { ComponentDef } from '../../game/core/registry'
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

/** What came of something a step did, and the line that says so. */
export interface LogicActionResult {
  ok: boolean
  summary: string
}

/** Game pieces to run once, as a spell or a lever would. */
export interface PieceRun {
  defs: readonly ComponentDef[]
  /** Who it is done to, and who it comes from; '' for no one. */
  target: string
  user: string
  /** The events the pieces may send, to hear which were. */
  hears: readonly string[]
  /** Those sent when it doesn't work out, for a test run that fails every roll. */
  fails: readonly string[]
  /** Runs given the same seed roll the same dice; left out, each rolls its own. */
  diceSeed?: string
}

/** What a board can read of someone or something: `null` for what it doesn't have (a lever has no health, someone off every map no position). */
export interface LogicThingInfo {
  id: string
  name: string
  /** The map it is on, as a map reference naming its map layer too. */
  map: string | null
  /** The tile it is on, on its own map. */
  position: [number, number] | null
  hp: number | null
  maxHp: number | null
}

/** Services provided by either the live Engine runtime or the side-effect-free Dry-Run Test Bench. */
export interface LogicRuntimeServices {
  getPlayer(): GraphValue
  getParty(): GraphValue
  /** Who stands within `radius` tiles of `center` in one map layer of a map (`layer` empty: the map's only one). */
  getEntitiesInRadius(mapRef: string, layer: string, center: [number, number], radius: number): GraphValue
  /** A character or anything placed on a map; null when there is no such thing in play. */
  getEntityInfo(entityId: string): LogicThingInfo | null
  hasComponent(entityId: string, component: string): boolean
  hasItem(entityId: string, what: { item: string; tag: string; equipped: boolean; count: number }): boolean
  /** Asks a condition of someone or something, or of the World when `target` is ''; not `ok` when it could not be asked. */
  testCondition(def: ConditionDef, target: string): LogicActionResult & { passed: boolean }
  /** The tags a wired thing carries (a character, an Item, a World…); null when its kind has no tags. */
  tagsOf(thing: GraphValue): string[] | null
  getStat(entityId: string, stat: string): number
  /** A flag of the World Save, or with `of` one of that thing's own. */
  getFlag(key: string, of?: string): string | number | boolean | undefined
  /** Sets it; `undefined` clears it. */
  setFlag(key: string, value: string | number | boolean | undefined, of?: string): LogicActionResult
  getFactionStanding(factionId: string): { power: number; stance: string }
  /** The World's time, and the weather on `map`. */
  getWorldTime(map: string): { dayPhase: string; weather: string; minutes: number }
  /** The minutes the world's clock has run; null when the world has none. */
  clockMinutes(): number | null
  /** How long a round lasts by the world's clock. */
  roundSeconds(): number
  /** The Test Bench's answer to every roll that passes or fails; left out or undefined, they are rolled. */
  simulatedCheck?(): boolean | undefined
  /** Runs game pieces and says which of their events were sent; not `ok` when they could not be run at all. */
  runPieces(run: PieceRun): LogicActionResult & { heard: readonly string[]; results: readonly EffectResult[] }
  /** Takes gold, `count` of an item (`item` empty: none) or both from someone: all of it, or nothing when they are short. */
  pay(targetId: string, price: { gold: number; item: string; count: number }): LogicActionResult & { paid: boolean }
  /** Moves someone to a tile of one map layer of a map (`layer` empty: the map's only one, else the one they are in). */
  moveEntity(targetId: string, mapRef: string, layer: string, position: [number, number]): { ok: boolean; summary: string }
  /** Sends someone to a destination, as walking through a door would: anything listening may hold, change or refuse it. */
  sendTo(targetId: string, to: DestinationRecord): { ok: boolean; summary: string }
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
    weatherOverride?: string
    seed?: number
    inputs?: Record<string, GraphValue>
  }): LogicActionResult | Promise<LogicActionResult>
  /** Gives a map weather of its own, or with `wholeWorld` sets the World's, which maps without their own have. */
  setMapWeather(args: { targetMap: string; wholeWorld: boolean; weather: string; mood: string; intensity: number; vfxPrefab: string }): LogicActionResult
  /** Takes a map's own weather away, so it has the World's again. */
  followWorldWeather(targetMap: string): LogicActionResult
  toggleMapLayer(targetMap: string, layerId: string, visible: boolean): LogicActionResult
  /** `spawner`: its id on `targetMap`, or `<map>:<id>`; `mode` as the Control Spawner piece has it. */
  controlSpawner(targetMap: string, spawner: string, mode: string): LogicActionResult
  /** Puts creatures on a map, side by side from a tile on; `ids` is who came, even when not all of them could. */
  spawnEntity(args: { map: string; position: [number, number]; creature: string; count: number; faction: string }): LogicActionResult & { ids: string[] }
  factionShift(factionId: string, powerDelta: number, stance: string, notice: string): LogicActionResult
  advanceClock(minutes: number): LogicActionResult
  logAlmanac(text: string): LogicActionResult
  playVfx(targetMap: string, position: [number, number], prefab: string, intensity: number): LogicActionResult
  /** Runs what listens for the signal in this world, through to the end. */
  emitSignal(signal: string, payload: string): LogicActionResult | Promise<LogicActionResult>
  callLogicBoard(boardId: string, inputs: Record<string, GraphValue>): LogicActionResult | Promise<LogicActionResult>
  invokeStoryboard(storyboardId: string): LogicActionResult
  openShop(args: { title: string; shopKey: string; tableId: string; buyRate: number; sellRate: number }): LogicActionResult
  openRest(args: { title: string; mode: 'short' | 'long'; fullRestore: boolean }): LogicActionResult
  /** Rolls a check with the target's own stats and skills; `problem` says why it could not be rolled. */
  skillCheck(targetId: string, checkId: string, dc: number): { passed: boolean; total: number; summary: string; problem?: string }
}

/** Runtime context carried through a Logic Board execution. */
export interface LogicGraphEnv extends GraphEnv {
  worldId: string
  /** The board running. */
  boardId: string
  activeMapRef: string
  triggererId: string
  sourceId: string
  /** Where this happened, in tiles. */
  position: [number, number]
  signal: string
  /** The text the signal came with. */
  payload: string
  boardInputs: Record<string, GraphValue>
  services: LogicRuntimeServices
  /** Deterministic PRNG helper for random/dice nodes. */
  random(): number
}

/** One path a step runs: everything wired to `port`, with the step's outputs as they are while it runs. */
export class LogicPulse {
  constructor(
    readonly port: string,
    readonly outputs?: GraphNodeResult,
    /** One turn of a loop: rolls are made again in it, and Stop Loop ends it. */
    readonly turn = false,
    /** Runs only this one of the steps wired to `port`, in their order from 0. */
    readonly only?: number
  ) {}
}

/** A step that waits: it yields the paths it runs and the work it waits for, and goes on once each has finished. */
export type LogicSteps = Generator<LogicPulse | Promise<unknown>, void, unknown>

/** Runs everything wired to `port`, then goes on with the step. */
export function* runPath(port: string, outputs?: GraphNodeResult): Generator<LogicPulse, void, unknown> {
  yield new LogicPulse(port, outputs)
}

/** Runs one of the steps wired to `port` (`io.stepsOn` counts them), then goes on with the step. */
export function* runOneOf(port: string, index: number): Generator<LogicPulse, void, unknown> {
  yield new LogicPulse(port, undefined, false, index)
}

/** Runs one turn of a loop; false once the loop has been stopped. */
export function* runTurn(port: string, outputs?: GraphNodeResult): Generator<LogicPulse, boolean, unknown> {
  return (yield new LogicPulse(port, outputs, true)) !== false
}

/** The answer of work that may take time, once it is there. */
export function* waitFor<T>(work: T | Promise<T>): Generator<Promise<T>, T, unknown> {
  return work instanceof Promise ? ((yield work) as T) : work
}

export interface LogicNodeIO extends GraphNodeIOBase<LogicGraphEnv> {
  /** Pushes an execution pulse out of `portId` (e.g. `next`, `true`, `false`, `loop`, `done`), run once the step itself is through. */
  fire(portId: string, extraOutputs?: GraphNodeResult): void
  /** How many steps are wired to an event output. */
  stepsOn(portId: string): number
  /** Ends the loop this step runs in once the step is through; false when it runs in none. */
  stopLoop(): boolean
  /**
   * Rolls again: every input read from here on is read and rolled anew. For the next turn of a loop, which then runs on
   * those rolls too, or the next of several targets; what runs after the step keeps the rolls it had before.
   */
  nextTurn(): void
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
  /** Its outputs are rolled: everything reading them gets the same roll, until the reading step runs again or a loop turns. */
  readonly rolls?: boolean
  /** Piece types this node already does, so no node is made for them from the piece registry. */
  readonly pieces?: readonly string[]
  /** Condition kinds this node already checks, so no node is made for them from the condition registry. */
  readonly conditions?: readonly string[]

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

  /** Executes when an `exec` event pulse arrives on an event input port. A step that loops or waits is a generator (`runTurn`, `runPath`, `waitFor`). */
  execute?(_io: LogicNodeIO, _inPort: string): void | LogicSteps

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
