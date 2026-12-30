import { useCallback, useMemo } from 'react'
import { ClipboardPaste, Copy, Eraser, ListTree, Plug, Wrench } from 'lucide-react'
import {
  ADDED_INPUTS_KEY,
  addedInputs,
  boundProperty,
  makeNodeProperty,
  COLLAPSED_KEY,
  EXPANDED_INPUTS_KEY,
  EXPANDED_OUTPUTS_KEY,
  EXPOSED_PORTS_KEY,
  PROPERTY_PARAM,
  SETTINGS_OPEN_KEY,
  SETTINGS_TAB_KEY,
  exposedPorts,
  graphTypeRegistry,
  inlineKey,
  inputParts,
  isGrid,
  nodeInputs,
  nodeOutputs,
  nodeParamFields,
  nodeParams,
  outputType,
  partHint,
  partLabel,
  portShapeOf,
  portTypeLabel,
  splitPort,
  valueNodeFor,
  valuePart,
  valueParts,
  addNode,
  fittingInputs,
  insertOnWire,
  makePlacedNode,
  wireConversionNote,
  wireFit,
  wireInput,
  wireTarget,
  type GraphNodeRun,
  type GraphNodeSpec,
  type GraphRun,
  type GraphValue,
  type MapInputSpec,
  type NodeLookup,
  type PlacedGraphDoc,
  type PlacedNodeDoc,
  type PortType
} from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { UndoableSetter } from '../../lib/commandHistory'
import type { MenuItem } from '../ui'
import { InlinePortEditor, hasPortEditor, readPortDefault } from './portEditors'
import { measureNodeHeight } from './layout'
import { insertOrderedEdgeByY, reorderPortEdges, syncOrderedEdgesFromCanvasMove } from './orderedPorts'
import { buildParamSettingSpecs, type ParamSettingSpec } from './paramPortRows'
import { bySection, settingTabs } from './settingTabs'
import { copyPortValue, useGraphClipboard, type PortValueClipboard } from './graphClipboard'
import { toast } from '../../store/toasts'
import { diagnoseGraph, graphCheckRegistry, type GraphCheckDef, type GraphFix, type GraphProblem } from './problems'
import { useGraphClipboardProps } from './useGraphClipboardProps'
import { useExtensions } from '../../lib/useExtensions'
import { noteFailure } from '../../store/problems'
import type { NodeGraphEditorProps } from './NodeGraphEditor'
import type { GraphNodeItem, GraphNodeTemplate, GraphPort, GraphPortTone, GraphWiring } from './types'

/** The port colour of a type, from its registration. */
export const toneOf = (type: PortType | null | undefined): GraphPortTone => (graphTypeRegistry.get(type?.type ?? '')?.tone ?? 'default') as GraphPortTone

/** The semantic flow role of a type, from its registration. */
const flowOf = (type: PortType | null | undefined): 'event' | 'data' | undefined => graphTypeRegistry.get(type?.type ?? '')?.flow

/** True when a runtime `GraphValue` is carried per cell across a 2D spatial grid (`Map` or `Field[T]`). */
function valueSpatial(value: GraphValue | null | undefined): boolean {
  if (!value) return false
  if (value.kind === 'map') return true
  if (value.kind === 'number') return value.lanes.some(isGrid)
  if (value.kind === 'tile') return isGrid(value.code)
  if (value.kind === 'biome') return isGrid(value.id)
  return false
}

/** Short unwired fallback line for input port tooltips. */
function defaultNoteOf(spec: MapInputSpec): string | undefined {
  if (spec.type.type === 'trigger' || spec.wireOnly) return undefined
  const def = readPortDefault(spec)
  if (typeof def === 'number') return `Default when unwired: ${def}`
  if (typeof def === 'boolean') return `Default when unwired: ${def ? 'True' : 'False'}`
  if (typeof def === 'string' && def) return `Default when unwired: "${def}"`
  if (Array.isArray(def) && def.length > 0 && def.length <= 4 && def.every((x) => typeof x === 'number')) {
    return `Default when unwired: (${def.join(', ')})`
  }
  return spec.optional ? 'Optional when unwired' : undefined
}

/** Width of a node whose inputs carry their own controls, so a control and an output share a row. */
const EDITOR_NODE_WIDTH = 372

/**
 * An input the node shows only while its settings are unfolded or it is wired: one in a section with a value
 * of its own to fall back on (a default, or a placeholder / optional input whose consumer plays its own value).
 */
const isSetting = (spec: MapInputSpec) =>
  spec.section !== undefined && (spec.default !== undefined || spec.placeholder !== undefined || spec.optional === true)

const stringList = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`

export interface GraphDocEditorOptions<N extends PlacedNodeDoc, G extends PlacedGraphDoc<N>> {
  /** Where the graph's node kinds are found (its node registry). */
  nodes: NodeLookup
  /** The node kinds offered in the add-node menu. */
  defs: readonly GraphNodeSpec[]
  graph: G
  setGraph: UndoableSetter<G>
  /** The graph's last run. */
  run: GraphRun | null
  /** Checks only this editor's graphs get (`graphCheckRegistry`'s run on every graph). */
  checks?: readonly GraphCheckDef<G>[]
  /** Copy / paste scope: nodes paste only into editors of the same scope. */
  clipboardScope: string
  selectedNodeId: string | null
  onSelectNode: (id: string | null) => void
  /** Settings new nodes of a kind start from (kept from the inspector). */
  nodeDefaults?: Record<string, Record<string, unknown>>
  /** What else changes when an input's inline value is set (a map's entry Size is the graph's size too). */
  afterInline?: (graph: G, nodeId: string, portId: string, raw: unknown) => G
  /** A node's body height (a node showing a picture is taller); 28 when not given. */
  bodyOf?: (def: GraphNodeSpec, run: GraphNodeRun | undefined) => { bodyHeight: number; bodyFlush?: boolean }
  /** A Value node was just made into this graph property (from its right-click menu): show it. */
  onPropertyMade?: (propertyId: string) => void
}

/** The selected node, its settings (the inspector's fields) and how to change them. */
export interface GraphDocSelection<N extends PlacedNodeDoc> {
  node: N
  def: GraphNodeSpec
  fields: ExtensionParamField[]
  values: Record<string, unknown>
  patch: (patch: Record<string, unknown>) => void
  reset: () => void
}

export type GraphDocEditorProps<N> = Pick<
  NodeGraphEditorProps<N>,
  | 'nodes'
  | 'edges'
  | 'entryNodeId'
  | 'templates'
  | 'legendDefs'
  | 'selectedNodeId'
  | 'onSelectNode'
  | 'onMoveNodes'
  | 'onConnect'
  | 'canConnect'
  | 'describeConnection'
  | 'wiring'
  | 'onDisconnect'
  | 'onAddNode'
  | 'onDeleteNodes'
  | 'extraNodeMenuItems'
  | 'extraPortMenuItems'
  | 'onAddInput'
  | 'onToggleFold'
  | 'onPickFoldTab'
  | 'onSetCollapsed'
  | 'onTogglePortExposed'
  | 'onRemoveInput'
  | 'onTogglePortExpand'
  | 'onReorderPortEdges'
  | 'clipboard'
>

/**
 * Everything a node graph editor of placed nodes (`PlacedGraphDoc`) does with its graph, for any node
 * registry: the `NodeGraphEditor` items (inline port fields, unfolding parts, settings fold, exposed
 * ports, problems shown on nodes), wiring by type, add / delete / paste, variadic inputs, the
 * problems of the shared and the editor's own graph checks with their fixes, and the selected node's
 * inspector. Spread `editorProps` onto `NodeGraphEditor`.
 */
export function useGraphDocEditor<N extends PlacedNodeDoc, G extends PlacedGraphDoc<N>>({
  nodes: lookup,
  defs,
  graph,
  setGraph,
  run,
  checks = [],
  clipboardScope,
  selectedNodeId,
  onSelectNode,
  nodeDefaults = {},
  afterInline,
  bodyOf,
  onPropertyMade
}: GraphDocEditorOptions<N, G>) {
  const properties = graph.properties
  const templates = useMemo<GraphNodeTemplate[]>(
    () =>
      [...defs]
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
        .map<GraphNodeTemplate>((def) => ({
          kind: def.id,
          group: def.group ?? 'Nodes',
          groupOrder: def.groupOrder,
          subgroup: def.subgroup,
          label: def.label,
          description: def.description,
          tone: toneOf(def.outputs[0]?.type)
        }))
        .concat(
          (properties ?? []).flatMap((p) => {
            const def = valueNodeFor(defs, p.type)
            return def
              ? [{ kind: def.id, id: `${PROPERTY_PARAM}/${p.id}`, group: 'Properties', label: p.name, description: p.hint ?? `This graph’s ${p.name}`, tone: toneOf({ type: p.type }), params: { [PROPERTY_PARAM]: p.id } }]
              : []
          })
        ),
    [defs, properties]
  )

  /** Stores an input's inline value. */
  const setInline = useCallback(
    (nodeId: string, portId: string, raw: unknown) =>
      setGraph((prev) => {
        const next = {
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n
            const params = { ...n.params, [inlineKey(portId)]: raw }
            if (raw === undefined) delete params[inlineKey(portId)]
            return { ...n, params }
          })
        }
        return afterInline ? afterInline(next, nodeId, portId, raw) : next
      }),
    [setGraph, afterInline]
  )

  /** Stores one copied inline value across multiple node/port targets in a single undo step. */
  const setInlineMany = useCallback(
    (targets: readonly { nodeId: string; portId: string }[], raw: unknown, label: string) => {
      if (!targets.length) return
      const byNode = new Map<string, string[]>()
      for (const t of targets) {
        const list = byNode.get(t.nodeId)
        if (list) list.push(t.portId)
        else byNode.set(t.nodeId, [t.portId])
      }
      setGraph((prev) => {
        let next: G = {
          ...prev,
          nodes: prev.nodes.map((n) => {
            const ports = byNode.get(n.id)
            if (!ports) return n
            const patch: Record<string, unknown> = {}
            for (const p of ports) patch[inlineKey(p)] = structuredClone(raw)
            return { ...n, params: { ...n.params, ...patch } }
          })
        }
        if (afterInline) {
          for (const t of targets) next = afterInline(next, t.nodeId, t.portId, structuredClone(raw))
        }
        return next
      }, label)
    },
    [setGraph, afterInline]
  )

  const copiedPort = useGraphClipboard((s) => s.portValue)

  /** Whether a copied port value can be pasted into `targetSpec` (data-driven via registered graph types). */
  const canPastePort = useCallback((targetSpec: MapInputSpec, clip: PortValueClipboard): boolean => {
    if (!hasPortEditor(targetSpec)) return false
    const targetType = graphTypeRegistry.get(targetSpec.type.type)
    if (!targetType?.inline) return false
    // What such a setting holds is its own shape, so it only goes back into the same setting.
    if (targetType.unwired) return targetSpec.type.type === clip.typeId && targetSpec.id === clip.portId
    if (targetSpec.type.type === clip.typeId) return true
    const sourceType = graphTypeRegistry.get(clip.typeId)
    if (!sourceType) return false
    if (targetType.widget && targetType.widget === sourceType.widget && (targetType.lanes ?? 1) === (sourceType.lanes ?? 1)) {
      return targetType.inline(clip.value) !== null
    }
    if (targetType.domain !== 'number' && sourceType.domain !== 'number' && targetType.inline(clip.value) !== null) {
      return true
    }
    return false
  }, [])

  /** Nodes in `selection` that have the exact same property (`portId` + compatible type) as `clip`. */
  const matchingSelectedTargets = useCallback(
    (selection: readonly string[], clip: PortValueClipboard): { nodeId: string; portId: string }[] => {
      const idSet = new Set(selection)
      const targets: { nodeId: string; portId: string }[] = []
      for (const n of graph.nodes) {
        if (!idSet.has(n.id)) continue
        const def = lookup.get(n.kind)
        if (!def) continue
        const match = nodeInputs(def, n.params).find((p) => p.id === clip.portId && canPastePort(p, clip))
        if (match) targets.push({ nodeId: n.id, portId: match.id })
      }
      return targets
    },
    [graph.nodes, lookup, canPastePort]
  )

  const patchNode = useCallback(
    (nodeId: string, update: (n: N) => N) => setGraph((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? update(n) : n)) })),
    [setGraph]
  )

  type SettingEntry =
    | { kind: 'port'; id: string; section?: string; common?: boolean; spec: MapInputSpec }
    | { kind: 'param'; id: string; section?: string; common?: boolean; param: ParamSettingSpec }

  const editorNodes = useMemo<GraphNodeItem<N>[]>(() => {
    const added = (node: N) => new Set(stringList(node.params[ADDED_INPUTS_KEY]))
    /** What the wire into an input gave on the last run (its parts follow from it: a Map's channels). */
    const incoming = (node: N, portId: string): GraphValue | null => {
      const edge = graph.edges.find((e) => e.toNodeId === node.id && wireTarget(lookup, graph, e) === portId)
      if (!edge) return null
      const [port, part] = splitPort(edge.fromPort)
      const whole = run?.nodes.get(edge.fromNodeId)?.outputs[port]
      return whole ? (part ? valuePart(whole, part) : whole) : null
    }
    /** The inputs with a wire into them or into one of their parts. */
    const wiredInto = (node: N) => new Set(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => splitPort(wireTarget(lookup, graph, e) ?? '')[0]))
    const isFoldOpen = (node: N, hasTabs: boolean) =>
      hasTabs ? node.params[SETTINGS_OPEN_KEY] !== false : node.params[SETTINGS_OPEN_KEY] === true

    const paramSpecsOf = (def: GraphNodeSpec, node: N, inputs: readonly MapInputSpec[]): ParamSettingSpec[] => {
      let fields: ExtensionParamField[] = []
      let values: Record<string, unknown> = node.params
      try {
        fields = nodeParamFields(def, node.params).filter((f) => f.id !== '$seed' || def.seeded)
        values = nodeParams(def, node.params)
      } catch (err) {
        noteFailure('graph', `Could not read settings for "${def.label}"`)(err)
        return []
      }
      return buildParamSettingSpecs(fields, values, new Set(inputs.map((i) => i.id)), (patch) =>
        patchNode(node.id, (n) => ({ ...n, params: { ...n.params, ...patch } }))
      )
    }

    /**
     * Partitions a node's inputs and inline settings into:
     * - `above`: primary inputs (`!isSetting`), small standalone choice rows, AND every wired setting port (always pinned in sight!)
     * - `under`: unwired settings of the active tab (when open) or unfolded settings list
     */
    const shownInputs = (def: GraphNodeSpec, node: N) => {
      const inputs = nodeInputs(def, node.params)
      const settingPorts = inputs.filter(isSetting)
      const own = inputs.filter((p) => !isSetting(p))
      const paramSpecs = paramSpecsOf(def, node, inputs)
      const inlineParams = settingPorts.length === 0 && paramSpecs.length <= 2 ? paramSpecs : []
      const foldedParams = inlineParams.length ? [] : paramSpecs

      const entries: SettingEntry[] = [
        ...settingPorts.map<SettingEntry>((spec) => ({ kind: 'port', id: spec.id, section: spec.section, common: spec.common, spec })),
        ...foldedParams.map<SettingEntry>((param) => ({ kind: 'param', id: param.port.id, section: param.section, common: param.common, param }))
      ]
      const wired = wiredInto(node)
      const pinnedEntries = entries.filter((e): e is Extract<SettingEntry, { kind: 'port' }> => e.kind === 'port' && wired.has(e.spec.id))
      const aboveEntries: SettingEntry[] = [
        ...inlineParams.map<SettingEntry>((param) => ({ kind: 'param', id: param.port.id, section: param.section, common: param.common, param })),
        ...own.map<SettingEntry>((spec) => ({ kind: 'port', id: spec.id, section: spec.section, common: spec.common, spec })),
        ...pinnedEntries
      ]
      const tabs = settingTabs(entries)
      const open = isFoldOpen(node, tabs.length > 0)
      if (!tabs.length) {
        const under = open ? [...bySection(entries).values()].flat().filter((e) => e.kind === 'param' || !wired.has(e.spec.id)) : []
        return { entries, paramSpecs, tabs, tab: undefined, open, above: aboveEntries, under, headed: true }
      }
      const tab = tabs.find((t) => t.id === node.params[SETTINGS_TAB_KEY]) ?? tabs[0]
      const under = open ? tab.inputs.filter((e) => e.kind === 'param' || !wired.has(e.spec.id)) : []
      return { entries, paramSpecs, tabs, tab, open, above: aboveEntries, under, headed: tab.headed }
    }
    /** Part rows currently shown under an input (when unfolded, or while a part is wired). */
    const shownInputParts = (node: N, spec: MapInputSpec) => {
      const parts = inputParts(spec, incoming(node, spec.id))
      const unfolded = new Set(stringList(node.params[EXPANDED_INPUTS_KEY])).has(spec.id)
      const partWired = new Set(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort))
      return { parts, unfolded, shown: parts.filter((p) => unfolded || partWired.has(p.id)) }
    }
    const foldedPortSummary = (spec: MapInputSpec): GraphPort => ({
      id: spec.id,
      label: spec.label,
      hint: spec.hint,
      tone: spec.tone ?? toneOf(spec.type),
      flow: spec.flow ?? flowOf(spec.type),
      shape: spec.shape ?? portShapeOf(spec.type.type),
      typeLabel: portTypeLabel(spec.type)
    })
    const settingsFold = (node: N, shownIn: ReturnType<typeof shownInputs>) => {
      const { entries, tabs, tab, open, above, under } = shownIn
      if (!entries.length) return {}
      const shownIds = new Set([...above, ...under].map((e) => e.id))
      const unwiredCount = entries.filter((e) => e.kind === 'param' || !above.some((a) => a.id === e.id)).length
      if (unwiredCount === 0 && !tabs.length) return {}
      // Count every rendered row above the fold (each input/param there plus any expanded/wired child part rows).
      const foldAt = above.reduce((count, e) => count + 1 + (e.kind === 'port' ? shownInputParts(node, e.spec).shown.length : 0), 0)
      return {
        foldLabel: `Settings (${unwiredCount})`,
        foldAt,
        foldOpen: open,
        ...(tab
          ? {
              foldTabs: tabs.map((t) => ({
                id: t.id,
                label: t.label,
                ports: t.inputs
                  .filter((e): e is Extract<SettingEntry, { kind: 'port' }> => e.kind === 'port' && !shownIds.has(e.id))
                  .map((e) => foldedPortSummary(e.spec))
              })),
              foldTab: tab.id
            }
          : {}),
        foldedInputs: entries
          .filter((e): e is Extract<SettingEntry, { kind: 'port' }> => e.kind === 'port' && !shownIds.has(e.id))
          .map((e) => foldedPortSummary(e.spec))
      }
    }
    /** Output rows: each port, then its parts when unfolded. Wired parts always stay listed so their wires stay put. */
    const outputRows = (def: GraphNodeSpec, node: N, outputs: Partial<Record<string, GraphValue>> | undefined): GraphPort[] => {
      const expanded = new Set(stringList(node.params[EXPANDED_OUTPUTS_KEY]))
      return nodeOutputs(def, node.params, graph).flatMap<GraphPort>((o) => {
        const value = outputs?.[o.id]
        const resolvedType = outputType(lookup, graph, node.id, o.id, run) ?? o.type
        const spatial = valueSpatial(value)
        const typeDef = graphTypeRegistry.get(o.type.type)
        const partIds = value
          ? valueParts(value).map((p) => p.id)
          : [...(typeDef?.parts ?? []), ...(typeDef?.reductions ?? []), ...(typeDef?.unfolds?.map((u) => u.id) ?? [])]
        const row: GraphPort = {
          id: o.id,
          label: o.label,
          hint: o.hint,
          tone: o.tone ?? toneOf(resolvedType),
          flow: o.flow ?? flowOf(resolvedType),
          shape: o.shape ?? portShapeOf(resolvedType.type, spatial),
          typeLabel: spatial && resolvedType.type !== 'map' ? `${portTypeLabel(resolvedType)} Grid` : portTypeLabel(resolvedType),
          ordered: o.ordered,
          addStepLabel: o.addStepLabel,
          expandable: partIds.length > 0,
          expanded: expanded.has(o.id),
          // An output node's results are always the graph's outputs, so only other nodes' outputs can be exposed.
          exposed: def.isOutput ? undefined : exposedPorts(node.params).includes(o.id)
        }
        const wired = graph.edges
          .filter((e) => e.fromNodeId === node.id && splitPort(e.fromPort)[0] === o.id && splitPort(e.fromPort)[1])
          .map((e) => splitPort(e.fromPort)[1] as string)
        const parts = expanded.has(o.id) ? partIds : []
        if (!parts.length && !wired.length) return [row]
        return [
          row,
          ...[...new Set([...parts, ...wired])].map((part) => {
            const childType = outputType(lookup, graph, node.id, `${o.id}.${part}`, run)
            const childVal = value ? valuePart(value, part) : null
            const childSpatial = valueSpatial(childVal)
            return {
              id: `${o.id}.${part}`,
              label: partLabel(resolvedType.type, part, value),
              hint: partHint(resolvedType.type, part, value),
              tone: toneOf(childType),
              shape: portShapeOf(childType?.type, childSpatial),
              typeLabel: childType ? (childSpatial && childType.type !== 'map' ? `${portTypeLabel(childType)} Grid` : portTypeLabel(childType)) : undefined,
              child: true
            }
          })
        ]
      })
    }
    // A node whose type is gone (or fails to draw) keeps the ports its wires use, so the wires stay visible until fixed.
    const wiredPorts = (ids: (string | undefined)[]) =>
      [...new Set(ids.filter((id): id is string => !!id))].map((id) => ({ id, label: id, tone: 'alert' as const }))
    /** A node whose own code failed while it was being drawn: its name, the error, and the ports its wires use. */
    const brokenItem = (node: N, err: unknown): GraphNodeItem<N> => ({
      id: node.id,
      title: node.label || lookup.get(node.kind)?.label || node.kind,
      subtitle: `Error: could not draw (${err instanceof Error ? err.message : String(err)})`,
      accentTone: 'alert',
      x: node.x,
      y: node.y,
      bodyHeight: 28,
      inputs: wiredPorts(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort)),
      outputs: wiredPorts(graph.edges.filter((e) => e.fromNodeId === node.id).map((e) => e.fromPort)),
      data: node
    })
    return graph.nodes.map((node) => {
      try {
        return itemOf(node)
      } catch (err) {
        return brokenItem(node, err)
      }
    })
    function itemOf(node: N): GraphNodeItem<N> {
      const def = lookup.get(node.kind)
      const nodeRun = run?.nodes.get(node.id)
      const issue = nodeRun?.issues[0]
      const summary = def?.summarize?.(node.params, nodeRun?.outputs ?? null)
      const shownIn = def ? shownInputs(def, node) : null
      const headed = new Set(shownIn?.headed ? shownIn.under : [])
      return {
        id: node.id,
        title: node.label || def?.titleFor?.(node.params, graph) || def?.label || node.kind,
        subtitle: issue ? `Error: ${issue}` : summary || def?.group,
        badge: nodeRun ? `${Math.round(nodeRun.ms)}ms` : def?.badge,
        accentTone: issue || !def ? 'alert' : (def.tone ?? toneOf(def.outputs[0]?.type)),
        x: node.x,
        y: node.y,
        isEntry: def?.isEntry,
        collapsed: node.params[COLLAPSED_KEY] === true,
        ...(def && bodyOf ? bodyOf(def, nodeRun) : { bodyHeight: 28 }),
        width: def && (nodeInputs(def, node.params).some(hasPortEditor) || (shownIn?.paramSpecs.length ?? 0) > 0) ? EDITOR_NODE_WIDTH : undefined,
        inputs: shownIn
          ? [...shownIn.above, ...shownIn.under].flatMap<GraphPort>((entry) => {
              const section = headed.has(entry) ? entry.section : undefined
              if (entry.kind === 'param') {
                return [{ ...entry.param.port, section }]
              }
              const i = entry.spec
              // An input that follows the graph shows what it follows, and goes on following it once set back to that.
              const follows = i.placeholderIn?.(graph)
              const spec = follows ? { ...i, placeholder: follows } : i
              const followed = follows && JSON.stringify(readPortDefault(spec))
              const { parts, unfolded, shown } = shownInputParts(node, i)
              // A wire into the whole input replaces its inline value, so its field goes (a part wire leaves the other parts).
              const wired = graph.edges.some((e) => e.toNodeId === node.id && wireTarget(lookup, graph, e) === i.id)
              const inVal = incoming(node, i.id)
              const inSpatial = valueSpatial(inVal)
              const row: GraphPort = {
                id: i.id,
                label: i.label,
                hint: i.hint,
                section,
                tone: i.tone ?? toneOf(i.type),
                flow: i.flow ?? flowOf(i.type),
                shape: i.shape ?? portShapeOf(i.type.type, inSpatial),
                typeLabel: portTypeLabel(i.type),
                wireable: !graphTypeRegistry.get(i.type.type)?.unwired,
                defaultNote: defaultNoteOf(spec),
                removable: added(node).has(i.id),
                preset: i.default !== undefined || i.stored !== undefined || !!i.optional,
                expandable: parts.length > 0,
                expanded: unfolded,
                editor:
                  hasPortEditor(i) && !wired ? (
                    <InlinePortEditor spec={spec} value={node.params[inlineKey(i.id)]} onChange={(raw) => setInline(node.id, i.id, followed && JSON.stringify(raw) === followed ? undefined : raw)} />
                  ) : undefined
              }
              return [
                row,
                ...shown.map((p) => ({
                  id: p.id,
                  label: p.label,
                  hint: p.hint,
                  section,
                  tone: toneOf(p.type),
                  shape: portShapeOf(p.type.type),
                  typeLabel: portTypeLabel(p.type),
                  child: true
                }))
              ]
            })
          : wiredPorts(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort)),
        addInputLabel: def?.variadic?.addLabel,
        ...(shownIn ? settingsFold(node, shownIn) : {}),
        outputs: def ? outputRows(def, node, nodeRun?.outputs) : wiredPorts(graph.edges.filter((e) => e.fromNodeId === node.id).map((e) => e.fromPort)),
        data: node
      }
    }
  }, [graph, run, lookup, setInline, patchNode, bodyOf])

  /** What a node took in and gives, by type: `A Biome · B Biome · T Color ▦ → Biome ▦` (▦ = per cell). */
  const typesLine = useCallback(
    (node: N) => {
      const def = lookup.get(node.kind)
      if (!def) return ''
      const name = (t: PortType | null) => (t ? (graphTypeRegistry.get(t.type)?.label ?? t.type) : '?')
      const ins = nodeInputs(def, node.params).flatMap((spec) => {
        const wire = graph.edges.find((e) => e.toNodeId === node.id && wireTarget(lookup, graph, e) === spec.id)
        return wire ? [`${spec.label} ${name(outputType(lookup, graph, wire.fromNodeId, wire.fromPort, run))}`] : []
      })
      const out = def.outputs[0] ? name(outputType(lookup, graph, node.id, def.outputs[0].id, run)) : ''
      return `${ins.join(' · ') || 'Nothing wired'}${out ? ` → ${out}` : ''}`
    },
    [graph, run, lookup]
  )

  const sharedChecks = useExtensions(graphCheckRegistry)
  const problems = useMemo<GraphProblem<G>[]>(
    () => diagnoseGraph<G>([...sharedChecks, ...checks], graph, run, lookup),
    [sharedChecks, checks, graph, run, lookup]
  )
  const applyFix = useCallback((fix: GraphFix<G>) => setGraph((prev) => fix.apply(prev)), [setGraph])
  const onAddInput = useCallback(
    (nodeId: string) =>
      patchNode(nodeId, (n) => ({
        ...n,
        params: { ...n.params, [ADDED_INPUTS_KEY]: [...stringList(n.params[ADDED_INPUTS_KEY]), `in_${crypto.randomUUID().slice(0, 6)}`] }
      })),
    [patchNode]
  )
  const onRemoveInput = useCallback(
    (nodeId: string, portId: string) =>
      setGraph((prev) => {
        const node = prev.nodes.find((n) => n.id === nodeId)
        const def = node && lookup.get(node.kind)
        if (!node || !def) return prev
        const params: Record<string, unknown> = { ...node.params, [ADDED_INPUTS_KEY]: addedInputs(node.params).filter((id) => id !== portId) }
        delete params[inlineKey(portId)]
        // An output that came with the input goes with it, and so do its wires.
        const kept = new Set(nodeOutputs(def, params, prev).map((o) => o.id))
        const gone = new Set(nodeOutputs(def, node.params, prev).flatMap((o) => (kept.has(o.id) ? [] : [o.id])))
        return {
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, params } : n)),
          edges: prev.edges.filter(
            (e) => !(e.toNodeId === nodeId && splitPort(e.toPort ?? '')[0] === portId) && !(e.fromNodeId === nodeId && gone.has(e.fromPort))
          )
        }
      }),
    [setGraph, lookup]
  )
  const onTogglePortExpand = useCallback(
    (nodeId: string, portId: string, side: 'in' | 'out') =>
      patchNode(nodeId, (n) => {
        const key = side === 'in' ? EXPANDED_INPUTS_KEY : EXPANDED_OUTPUTS_KEY
        const current = stringList(n.params[key])
        const next = current.includes(portId) ? current.filter((id) => id !== portId) : [...current, portId]
        return { ...n, params: { ...n.params, [key]: next } }
      }),
    [patchNode]
  )
  /** A wire may go into an input only when what the output gives reaches that input as something it can use. */
  const canConnect = useCallback(
    (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => wireFit(lookup, graph, fromNodeId, fromPort, toNodeId, toPort, run) === null,
    [graph, run, lookup]
  )
  const describeConnection = useCallback(
    (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string) => wireConversionNote(lookup, graph, fromNodeId, fromPort, toNodeId, toPort, run),
    [graph, run, lookup]
  )
  const onTogglePortExposed = useCallback(
    (nodeId: string, portId: string) =>
      patchNode(nodeId, (n) => {
        const current = exposedPorts(n.params)
        const next = current.includes(portId) ? current.filter((id) => id !== portId) : [...current, portId]
        return { ...n, params: { ...n.params, [EXPOSED_PORTS_KEY]: next } }
      }),
    [patchNode]
  )
  const onSetCollapsed = useCallback(
    (nodeIds: readonly string[], collapsed: boolean) => {
      const ids = new Set(nodeIds)
      setGraph((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (ids.has(n.id) ? { ...n, params: { ...n.params, [COLLAPSED_KEY]: collapsed } } : n)) }))
    },
    [setGraph]
  )
  const onToggleFold = useCallback(
    (nodeId: string) => {
      const curOpen = editorNodes.find((x) => x.id === nodeId)?.foldOpen ?? false
      patchNode(nodeId, (n) => ({ ...n, params: { ...n.params, [SETTINGS_OPEN_KEY]: !curOpen } }))
    },
    [editorNodes, patchNode]
  )
  /** Shows a tab of a node's settings, unfolding them. */
  const onPickFoldTab = useCallback(
    (nodeId: string, tab: string) => patchNode(nodeId, (n) => ({ ...n, params: { ...n.params, [SETTINGS_OPEN_KEY]: true, [SETTINGS_TAB_KEY]: tab } })),
    [patchNode]
  )
  /** Makes a Value node into a new graph property named after it, starting at its value, and binds it to it. */
  const makeProperty = useCallback(
    (nodeId: string) => {
      const node = graph.nodes.find((n) => n.id === nodeId)
      const def = node ? lookup.get(node.kind) : undefined
      if (!node || !def?.valueType) return
      const own = nodeInputs(def, node.params)[0]
      const value = def.heldValue?.(node.params) ?? (own ? readPortDefault(own) : undefined)
      const made = makeNodeProperty(graph, nodeId, {
        name: node.label || def.label,
        type: def.valueType,
        ...(value !== undefined ? { value } : {}),
        ...(own?.span ? { span: own.span } : {})
      })
      setGraph(() => made.graph, 'Make property')
      onPropertyMade?.(made.id)
    },
    [graph, lookup, setGraph, onPropertyMade]
  )

  /** One-click: creates an exposed GraphProperty from an input port, spawns its bound Value node, and wires it in. */
  const exposeInputAsProperty = useCallback(
    (nodeId: string, spec: MapInputSpec) => {
      const node = graph.nodes.find((n) => n.id === nodeId)
      const valDef = valueNodeFor(defs, spec.type.type)
      if (!node || !valDef) return
      const stored = node.params[inlineKey(spec.id)]
      const effective = stored !== undefined ? stored : readPortDefault(spec)
      const existingIds = new Set((graph.properties ?? []).map((p) => p.id))
      const slug =
        spec.label
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '') || 'prop'
      let propId = slug
      for (let i = 2; existingIds.has(propId); i++) propId = `${slug}_${i}`
      const prop = {
        id: propId,
        name: spec.label,
        type: spec.type.type,
        exposed: true,
        ...(effective !== undefined ? { value: effective } : {}),
        ...(spec.hint ? { hint: spec.hint } : {}),
        ...(spec.section ? { section: spec.section } : {}),
        ...(spec.span ? { span: spec.span } : {})
      }
      const valNodeId = newId('n')
      const outPort = valDef.outputs[0]?.id ?? 'value'
      const valNode = {
        id: valNodeId,
        kind: valDef.id,
        x: Math.round(node.x - 270),
        y: Math.round(node.y),
        params: nodeParams(valDef, { [PROPERTY_PARAM]: propId })
      } as N
      setGraph(
        (prev) => ({
          ...prev,
          properties: [...(prev.properties ?? []), prop],
          nodes: [...prev.nodes, valNode],
          edges: [
            ...prev.edges.filter((e) => !(e.toNodeId === nodeId && e.toPort === spec.id)),
            { id: newId('e'), fromNodeId: valNodeId, fromPort: outPort, toNodeId: nodeId, toPort: spec.id }
          ]
        }),
        `Expose "${spec.label}" as property`
      )
      onPropertyMade?.(propId)
      toast.success('Exposed as Property', `"${spec.label}" is now configurable wherever this graph is used`)
    },
    [graph, defs, setGraph, onPropertyMade]
  )

  const extraNodeMenuItems = useCallback(
    (item: GraphNodeItem<N>, selection: readonly string[]): MenuItem[] => {
      const node = graph.nodes.find((n) => n.id === item.id)
      const def = node ? lookup.get(node.kind) : undefined
      const propertyItems: MenuItem[] =
        node && def?.valueType && !boundProperty(node.params)
          ? [{ label: 'Make a property', icon: <ListTree className="h-3 w-3" />, hint: 'A property of this graph named after it, starting at its value', onSelect: () => makeProperty(item.id) }]
          : []
      const fixes: MenuItem[] = problems
        .filter((p) => p.nodeId === item.id)
        .flatMap((p) => p.fixes ?? [])
        .map((fix) => ({ label: fix.label, icon: <Wrench className="h-3 w-3" />, onSelect: () => applyFix(fix) }))
      const pasteItems: MenuItem[] = []
      if (copiedPort) {
        const targets = matchingSelectedTargets(selection, copiedPort)
        if (targets.length > 0) {
          const label =
            targets.length === 1 && selection.length === 1
              ? `Paste "${copiedPort.label}"`
              : `Paste "${copiedPort.label}" to ${targets.length} selected node${targets.length === 1 ? '' : 's'}`
          pasteItems.push({
            label,
            icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
            onSelect: () => {
              setInlineMany(targets, copiedPort.value, label)
              toast.info('Pasted', `"${copiedPort.label}" → ${targets.length} node${targets.length === 1 ? '' : 's'}`)
            }
          })
        }
      }
      const foldItems: MenuItem[] = item.foldLabel
        ? [{ label: item.foldOpen ? 'Hide unwired setting inputs' : 'Show settings as inputs', icon: <Plug className="h-3 w-3" />, onSelect: () => onToggleFold(item.id) }]
        : []
      return [...propertyItems, ...pasteItems, ...fixes, ...foldItems]
    },
    [graph.nodes, lookup, makeProperty, problems, applyFix, onToggleFold, copiedPort, matchingSelectedTargets, setInlineMany]
  )

  const extraPortMenuItems = useCallback(
    (item: GraphNodeItem<N>, port: GraphPort, side: 'in' | 'out', selection: readonly string[]): MenuItem[] => {
      if (side !== 'in' || port.child) return []
      const node = graph.nodes.find((n) => n.id === item.id)
      const def = node ? lookup.get(node.kind) : undefined
      const spec = node && def ? nodeInputs(def, node.params).find((p) => p.id === port.id) : undefined
      if (!node || !spec || !hasPortEditor(spec)) return []

      const valDef = valueNodeFor(defs, spec.type.type)
      const items: MenuItem[] = [
        ...(valDef
          ? [
              {
                label: `Expose "${spec.label}" as property`,
                icon: <Plug className="h-3.5 w-3.5 text-accent" />,
                hint: 'Creates an exposed property and wires it here so traps, triggers, and runners can override it',
                onSelect: () => exposeInputAsProperty(node.id, spec)
              }
            ]
          : []),
        {
          label: `Copy "${spec.label}" value`,
          icon: <Copy className="h-3.5 w-3.5" />,
          onSelect: () => {
            const stored = node.params[inlineKey(spec.id)]
            const effective = stored !== undefined ? stored : readPortDefault(spec)
            if (effective === undefined) return
            copyPortValue({ portId: spec.id, label: spec.label, typeId: spec.type.type, value: effective })
            toast.info('Copied', `"${spec.label}"`)
          }
        }
      ]
      if (node.params[inlineKey(spec.id)] !== undefined) {
        items.push({ label: `Clear "${spec.label}"`, icon: <Eraser className="h-3.5 w-3.5" />, onSelect: () => setInline(node.id, spec.id, undefined) })
      }

      if (copiedPort && canPastePort(spec, copiedPort)) {
        const pasteLabel = copiedPort.label === spec.label ? `Paste "${copiedPort.label}"` : `Paste "${copiedPort.label}" into "${spec.label}"`
        items.push({
          label: pasteLabel,
          icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
          onSelect: () => {
            setInline(node.id, spec.id, structuredClone(copiedPort.value))
            toast.info('Pasted', `"${copiedPort.label}" → "${spec.label}"`)
          }
        })
      }

      if (copiedPort && selection.length > 1) {
        const targets = matchingSelectedTargets(selection, copiedPort)
        if (targets.length > 1) {
          const multiLabel = `Paste "${copiedPort.label}" to ${targets.length} selected nodes`
          items.push({
            label: multiLabel,
            icon: <ClipboardPaste className="h-3.5 w-3.5 text-accent" />,
            onSelect: () => {
              setInlineMany(targets, copiedPort.value, multiLabel)
              toast.info('Pasted', `"${copiedPort.label}" → ${targets.length} nodes`)
            }
          })
        }
      }

      return items
    },
    [graph.nodes, lookup, defs, exposeInputAsProperty, copiedPort, canPastePort, setInline, matchingSelectedTargets, setInlineMany]
  )

  const editorEdges = useMemo(
    () => graph.edges.map((e) => ({ id: e.id, fromNodeId: e.fromNodeId, fromPort: e.fromPort, toNodeId: e.toNodeId, toPort: e.toPort })),
    [graph.edges]
  )
  const entryNodeId = useMemo(() => graph.nodes.find((n) => lookup.get(n.kind)?.isEntry)?.id, [graph.nodes, lookup])

  const isOrderedOut = useCallback(
    (doc: G, nodeId: string, portId: string): boolean => {
      const n = doc.nodes.find((x) => x.id === nodeId)
      const def = n ? lookup.get(n.kind) : undefined
      return Boolean(def && n && nodeOutputs(def, n.params, doc).some((o) => o.id === portId && o.ordered === true))
    },
    [lookup]
  )

  const onMoveNodes = useCallback(
    (positions: Record<string, { x: number; y: number }>) =>
      setGraph(
        (prev) => {
          const nextNodes = prev.nodes.map((n) => (positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n))
          const syncedEdges = syncOrderedEdgesFromCanvasMove(
            prev.nodes,
            prev.edges,
            positions,
            (nId, pId) => isOrderedOut(prev, nId, pId),
            (nId) => {
              const item = editorNodes.find((x) => x.id === nId)
              return item ? measureNodeHeight(item, editorEdges) : 96
            }
          )
          return { ...prev, nodes: nextNodes, ...(syncedEdges ? { edges: syncedEdges } : {}) }
        },
        'Move nodes',
        `move:${Object.keys(positions).sort().join(',')}`
      ),
    [setGraph, isOrderedOut, editorNodes, editorEdges]
  )

  const onReorderPortEdges = useCallback(
    (fromNodeId: string, fromPort: string, orderedEdgeIds: readonly string[], arrangedPositions?: Record<string, { x: number; y: number }>) =>
      setGraph((prev) => ({
        ...prev,
        edges: reorderPortEdges(prev.edges, fromNodeId, fromPort, orderedEdgeIds),
        ...(arrangedPositions
          ? {
              nodes: prev.nodes.map((n) => (arrangedPositions[n.id] ? { ...n, x: arrangedPositions[n.id].x, y: arrangedPositions[n.id].y } : n))
            }
          : {})
      }), 'Reorder sequence steps'),
    [setGraph]
  )

  /** The graph with a new wire; with no input named it goes into the one that suits it best, and nothing is wired when none does. */
  const connected = useCallback(
    (prev: G, fromNodeId: string, fromPort: string, toNodeId: string, toPort?: string): G => {
      const resolvedToPort = toPort ?? wireInput(lookup, prev, fromNodeId, fromPort, toNodeId, run)
      if (!resolvedToPort) return prev
      const targetNode = prev.nodes.find((n) => n.id === toNodeId)
      const targetDef = targetNode ? lookup.get(targetNode.kind) : undefined
      const targetInputs = targetDef && targetNode ? nodeInputs(targetDef, targetNode.params) : []
      const firstInput = targetInputs[0]?.id
      const fromOrdered = isOrderedOut(prev, fromNodeId, fromPort)
      if (!fromOrdered) {
        const exists = prev.edges.some(
          (e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort && e.toNodeId === toNodeId && e.toPort === resolvedToPort
        )
        if (exists) return prev
      }
      const targetSpec = targetInputs.find((i) => i.id === resolvedToPort)
      const isEventTarget = Boolean(targetSpec && (targetSpec.flow === 'event' || flowOf(targetSpec.type) === 'event'))
      // Data inputs take a single incoming wire (replacing any previous wire); event/flow inputs accept fan-in and multi-step sequences.
      const filtered = isEventTarget ? prev.edges : prev.edges.filter((e) => !(e.toNodeId === toNodeId && (e.toPort ?? firstInput) === resolvedToPort))
      const created = { id: newId('e'), fromNodeId, fromPort, toNodeId, toPort: resolvedToPort }
      const edges = fromOrdered ? insertOrderedEdgeByY(prev.nodes, filtered, created) : [...filtered, created]
      return { ...prev, edges }
    },
    [lookup, run, isOrderedOut]
  )

  const onConnect = useCallback(
    (fromNodeId: string, fromPort: string, toNodeId: string, toPort?: string) => {
      if (fromNodeId !== toNodeId) setGraph((prev) => connected(prev, fromNodeId, fromPort, toNodeId, toPort))
    },
    [setGraph, connected]
  )

  const onDisconnect = useCallback((edgeId: string) => setGraph((prev) => ({ ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) })), [setGraph])

  /** A new node of a kind, with the settings kept for that kind and any given. */
  const newNode = useCallback(
    (kind: string, at: { x: number; y: number }, params?: Record<string, unknown>) => makePlacedNode(lookup, kind, at, { ...(nodeDefaults[kind] ?? {}), ...params }) as N,
    [lookup, nodeDefaults]
  )

  const onAddNode = useCallback(
    (kind: string, at: { x: number; y: number }, autoConnectFrom?: { fromNodeId: string; fromPort: string }, params?: Record<string, unknown>) => {
      const node = newNode(kind, at, params)
      setGraph((prev) => {
        const next = addNode(prev, node)
        return autoConnectFrom ? connected(next, autoConnectFrom.fromNodeId, autoConnectFrom.fromPort, node.id) : next
      })
      onSelectNode(node.id)
      return node.id
    },
    [newNode, connected, setGraph, onSelectNode]
  )

  const wiring = useMemo<GraphWiring>(
    () => ({
      offerFrom: (nodeId, portId) => {
        const type = outputType(lookup, graph, nodeId, portId, run)
        if (!type) return null
        return {
          title: `Connect ${portTypeLabel(type)}`,
          fit: ({ kind, params }) => {
            const def = lookup.get(kind)
            const best = def && fittingInputs(def, newNode(kind, { x: 0, y: 0 }, params).params, type)[0]
            return best ? { into: best.input.label, rank: best.rank } : null
          }
        }
      },
      offerBetween: (edgeId) => {
        const edge = graph.edges.find((e) => e.id === edgeId)
        const type = edge && outputType(lookup, graph, edge.fromNodeId, edge.fromPort, run)
        if (!type) return null
        return {
          title: `Insert on ${portTypeLabel(type)} wire`,
          fit: ({ kind, params }) => {
            const node = newNode(kind, { x: 0, y: 0 }, params)
            const best = insertOnWire(lookup, addNode(graph, node), edgeId, node.id, run)?.input
            return best ? { into: best.input.label, rank: best.rank } : null
          }
        }
      },
      insertPorts: (edgeId, nodeId) => {
        const made = insertOnWire(lookup, graph, edgeId, nodeId, run)
        return made && { inPort: made.input.input.id, outPort: made.outPort }
      },
      insertNode: (edgeId, nodeId, at) =>
        setGraph((prev) => {
          const moved = { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x: Math.round(at.x), y: Math.round(at.y) } : n)) }
          return insertOnWire(lookup, moved, edgeId, nodeId, run)?.graph ?? moved
        }, 'Insert node on wire'),
      addBetween: (edgeId, { kind, params }, at) => {
        const node = newNode(kind, at, params)
        setGraph((prev) => {
          const next = addNode(prev, node)
          return insertOnWire(lookup, next, edgeId, node.id, run)?.graph ?? next
        }, 'Insert node on wire')
        onSelectNode(node.id)
      }
    }),
    [lookup, graph, run, newNode, setGraph, onSelectNode]
  )

  /** Places the Value node of a property's type, bound to it (a property dragged onto the canvas). */
  const placeProperty = useCallback(
    (propertyId: string, at: { x: number; y: number }) => {
      const p = graph.properties?.find((q) => q.id === propertyId)
      const def = p ? valueNodeFor(defs, p.type) : undefined
      return def ? onAddNode(def.id, at, undefined, { [PROPERTY_PARAM]: propertyId }) : undefined
    },
    [defs, graph.properties, onAddNode]
  )

  const clipboard = useGraphClipboardProps({
    scope: clipboardScope,
    nodes: graph.nodes,
    edges: graph.edges,
    insert: ({ nodes, edges }) => {
      setGraph((prev) => ({ ...prev, nodes: [...prev.nodes, ...nodes], edges: [...prev.edges, ...edges] }), nodes.length === 1 ? 'Paste node' : `Paste ${nodes.length} nodes`)
      onSelectNode(nodes[0]?.id ?? null)
      return nodes.map((n) => n.id)
    }
  })

  const onDeleteNodes = useCallback(
    (ids: readonly string[]) => {
      const idSet = new Set(ids)
      setGraph((prev) => ({
        ...prev,
        nodes: prev.nodes.filter((n) => !idSet.has(n.id)),
        edges: prev.edges.filter((e) => !idSet.has(e.fromNodeId) && !idSet.has(e.toNodeId))
      }))
      if (selectedNodeId && idSet.has(selectedNodeId)) onSelectNode(null)
    },
    [setGraph, selectedNodeId, onSelectNode]
  )

  const selected = useMemo<GraphDocSelection<N> | null>(() => {
    const node = graph.nodes.find((n) => n.id === selectedNodeId)
    const def = node ? lookup.get(node.kind) : undefined
    if (!node || !def) return null
    // A node whose own settings code fails shows no settings rather than taking the inspector down.
    const safely = <T,>(read: () => T, fallback: T): T => {
      try {
        return read()
      } catch (err) {
        noteFailure('extensions', `Could not read the settings of "${def.label}"`)(err)
        return fallback
      }
    }
    return {
      node,
      def,
      fields: safely(() => nodeParamFields(def, node.params), []),
      values: safely(() => nodeParams(def, node.params), node.params),
      patch: (patch) => patchNode(node.id, (n) => ({ ...n, params: { ...n.params, ...patch } })),
      reset: () => patchNode(node.id, (n) => ({ ...n, params: nodeParams(def, {}) }))
    }
  }, [graph.nodes, selectedNodeId, lookup, patchNode])

  const editorProps: GraphDocEditorProps<N> = {
    nodes: editorNodes,
    edges: editorEdges,
    entryNodeId,
    templates,
    legendDefs: defs,
    selectedNodeId,
    onSelectNode,
    onMoveNodes,
    onConnect,
    canConnect,
    describeConnection,
    wiring,
    onDisconnect,
    onAddNode,
    onDeleteNodes,
    extraNodeMenuItems,
    extraPortMenuItems,
    onAddInput,
    onToggleFold,
    onPickFoldTab,
    onSetCollapsed,
    onTogglePortExposed,
    onRemoveInput,
    onTogglePortExpand,
    onReorderPortEdges,
    clipboard
  }

  return { editorProps, problems, applyFix, patchNode, typesLine, selected, placeProperty }
}
