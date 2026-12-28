import { ExtensionRegistry } from '../registry'
import type { ExtensionParamField } from '../paramSchema'
import type { ExportFields } from '../../game/storyboards/exports'
import type { ExposableFieldSpec, StoryNodeCategory } from '../../game/storyboards/types'
import type { NodeDef, PortSpec, PortTone } from './nodeDef'

/** The tones a board draws its nodes and ports in. */
export type BoardTone = Extract<PortTone, 'default' | 'accent' | 'ok' | 'alert' | 'cyan'>

export interface BoardPortSpec extends PortSpec {
  tone?: BoardTone
}

/** A kind of board node (Storyboards / Logic Boards). How it runs lives in the engine and headless runners' own registries. */
export interface BoardNodeSpec extends NodeDef<PortSpec, BoardPortSpec> {
  readonly tone?: BoardTone
  /** Which graph editor hosts this node (e.g. 'storyboard', or a custom Module graph). */
  readonly graphScope: string
  /** Spawn menu group / category (e.g. 'composite' | 'decorator' | 'condition' | 'leaf' | 'Custom'). */
  readonly group: string
  /** Storyboard-specific: true when this node takes over the visual stage. */
  readonly stage?: boolean
  /** Storyboard-specific: true when this node pauses for interactive screen input. */
  readonly waitsForScreen?: boolean
  /** True when this node invokes a nested sub-graph board (`sub_storyboard`). */
  readonly subGraph?: boolean
  readonly outputs: readonly BoardPortSpec[]
  readonly getOutputs?: (data: Record<string, unknown>) => BoardPortSpec[]
  readonly defaultData: Record<string, unknown>
  /** Declarative parameter schema rendered automatically by `ExtensionSchemaInspector`. */
  readonly params?: readonly ExtensionParamField[]
  readonly getSubtitle?: (data: Record<string, unknown>) => string | undefined
  readonly exports?: ExportFields
  /** Behaviour-tree role; nodes that don't say are leafs. */
  readonly category?: StoryNodeCategory
  /** Short tag on the node's title bar; derived from its id when unset. */
  readonly badge?: string
  /** Fields a Sub-Graph call can override on this node. */
  readonly exposable?: readonly ExposableFieldSpec[]
  /** Label of the node's "add output" row, or undefined when it can't grow (any more). */
  addOutputLabel?(data: Record<string, unknown>): string | undefined
  /** The data change that adds one output, and that output's id; null when it can't grow. */
  addOutput?(data: Record<string, unknown>): { dataPatch: Record<string, unknown>; newPortId: string } | null
  /** The data change that removes output `portId`, and every port it takes with it; null when it can't go. */
  removeOutput?(data: Record<string, unknown>, portId: string): { dataPatch: Record<string, unknown>; prunedPorts: string[] } | null
  /** Whether output `portId` can be removed. */
  canRemoveOutput?(data: Record<string, unknown>, portId: string): boolean
  /** The output wire a result named `portId` leaves by, when that isn't `portId` itself. */
  routeOutput?(data: Record<string, unknown>, portId: string): string
}

/**
 * Base class for a board node: one class per file, registered with `registerBoardNode` (built-in ones from
 * `shared/game/storyboards/nodes/defs/` with owner `'builtin'`; Modules: `sdk.registerGraphNode`).
 */
export abstract class BoardNodeDef implements BoardNodeSpec {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly group: string
  readonly graphScope: string = 'storyboard'
  readonly outputs: readonly BoardPortSpec[] = [{ id: 'next', label: 'Next', tone: 'default' }]
  readonly defaultData: Record<string, unknown> = {}
}

export const boardNodeRegistry = new ExtensionRegistry<BoardNodeSpec>('graph.nodes')

/** Owner of the board nodes Seven itself ships. */
export const BUILTIN_BOARD_NODE_OWNER = 'builtin'

export function registerBoardNode(def: BoardNodeSpec, ownerId?: string): () => void {
  return boardNodeRegistry.register(def, ownerId)
}

export function resolveBoardNode(id: string): BoardNodeSpec | null {
  return boardNodeRegistry.get(id) ?? null
}
