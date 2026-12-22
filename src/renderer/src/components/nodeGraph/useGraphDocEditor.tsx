import { useCallback, useMemo } from 'react'
import { ClipboardPaste, Copy, Plug, Wrench } from 'lucide-react'
import {
  ADDED_INPUTS_KEY,
  COLLAPSED_KEY,
  EXPANDED_INPUTS_KEY,
  EXPANDED_OUTPUTS_KEY,
  EXPOSED_PORTS_KEY,
  SETTINGS_OPEN_KEY,
  exposedPorts,
  graphTypeRegistry,
  inlineKey,
  inputParts,
  nodeInputs,
  nodeOutputs,
  nodeParamFields,
  nodeParams,
  outputType,
  splitPort,
  valuePart,
  valueParts,
  wireFit,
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
import { copyPortValue, useGraphClipboard, type PortValueClipboard } from './graphClipboard'
import { toast } from '../../store/toasts'
import { diagnoseGraph, graphCheckRegistry, type GraphCheckDef, type GraphFix, type GraphProblem } from './problems'
import { useGraphClipboardProps } from './useGraphClipboardProps'
import { useExtensions } from '../../lib/useExtensions'
import { noteFailure } from '../../store/problems'
import type { NodeGraphEditorProps } from './NodeGraphEditor'
import type { GraphNodeItem, GraphNodeTemplate, GraphPort, GraphPortTone } from './types'

/** The port colour of a type, from its registration. */
export const toneOf = (type: PortType | null | undefined): GraphPortTone => (graphTypeRegistry.get(type?.type ?? '')?.tone ?? 'default') as GraphPortTone

/** The semantic flow role of a type, from its registration. */
const flowOf = (type: PortType | null | undefined): 'event' | 'data' | undefined => graphTypeRegistry.get(type?.type ?? '')?.flow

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
  | 'selectedNodeId'
  | 'onSelectNode'
  | 'onMoveNodes'
  | 'onConnect'
  | 'canConnect'
  | 'onDisconnect'
  | 'onAddNode'
  | 'onDeleteNodes'
  | 'extraNodeMenuItems'
  | 'extraPortMenuItems'
  | 'onAddInput'
  | 'onToggleFold'
  | 'onSetCollapsed'
  | 'onTogglePortExposed'
  | 'onRemoveInput'
  | 'onTogglePortExpand'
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
  bodyOf
}: GraphDocEditorOptions<N, G>) {
  const templates = useMemo<GraphNodeTemplate[]>(
    () =>
      [...defs]
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
        .map((def) => ({
          kind: def.id,
          group: def.group ?? 'Nodes',
          groupOrder: def.groupOrder,
          subgroup: def.subgroup,
          label: def.label,
          description: def.description,
          tone: toneOf(def.outputs[0]?.type)
        })),
    [defs]
  )

  /** Stores an input's inline value. */
  const setInline = useCallback(
    (nodeId: string, portId: string, raw: unknown) =>
      setGraph((prev) => {
        const next = { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, params: { ...n.params, [inlineKey(portId)]: raw } } : n)) }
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
    const foldOpen = (node: N) => node.params[SETTINGS_OPEN_KEY] === true
    /** The node's own inputs, then its setting inputs: all of them when unfolded, else only the wired ones. */
    const inputPorts = (def: GraphNodeSpec, node: N) => {
      const open = foldOpen(node)
      const wired = wiredInto(node)
      return nodeInputs(def, node.params).filter((p) => !isSetting(p) || open || wired.has(p.id))
    }
    /** Part rows currently shown under an input (when unfolded, or while a part is wired). */
    const shownInputParts = (node: N, spec: MapInputSpec) => {
      const parts = inputParts(spec, incoming(node, spec.id))
      const unfolded = new Set(stringList(node.params[EXPANDED_INPUTS_KEY])).has(spec.id)
      const partWired = new Set(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort))
      return { parts, unfolded, shown: parts.filter((p) => unfolded || partWired.has(p.id)) }
    }
    const settingsFold = (def: GraphNodeSpec, node: N) => {
      const settings = nodeInputs(def, node.params).filter(isSetting)
      if (!settings.length) return {}
      const shown = inputPorts(def, node)
      const shownIds = new Set(shown.map((p) => p.id))
      // Count every rendered row above the fold (each non-setting input plus any expanded/wired child part rows).
      const foldAt = shown.filter((p) => !isSetting(p)).reduce((count, p) => count + 1 + shownInputParts(node, p).shown.length, 0)
      return {
        foldLabel: `Settings (${settings.length})`,
        foldAt,
        foldOpen: foldOpen(node),
        foldedInputs: settings.filter((p) => !shownIds.has(p.id)).map((p) => ({ id: p.id, label: p.label, hint: p.hint, tone: toneOf(p.type) }))
      }
    }
    /** Output rows: each port, then its parts when unfolded. Wired parts always stay listed so their wires stay put. */
    const outputRows = (def: GraphNodeSpec, node: N, outputs: Partial<Record<string, GraphValue>> | undefined): GraphPort[] => {
      const expanded = new Set(stringList(node.params[EXPANDED_OUTPUTS_KEY]))
      return nodeOutputs(def, node.params).flatMap<GraphPort>((o) => {
        const value = outputs?.[o.id]
        const typeDef = graphTypeRegistry.get(o.type.type)
        const partIds = value
          ? valueParts(value).map((p) => p.id)
          : [...(typeDef?.parts ?? []), ...(typeDef?.reductions ?? []), ...(typeDef?.unfolds?.map((u) => u.id) ?? [])]
        const row: GraphPort = {
          id: o.id,
          label: o.label,
          hint: o.hint,
          tone: toneOf(outputType(lookup, graph, node.id, o.id, run)),
          flow: flowOf(outputType(lookup, graph, node.id, o.id, run)),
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
          ...[...new Set([...parts, ...wired])].map((part) => ({
            id: `${o.id}.${part}`,
            label: part,
            tone: toneOf(outputType(lookup, graph, node.id, `${o.id}.${part}`, run)),
            child: true
          }))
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
      return {
        id: node.id,
        title: node.label || def?.label || node.kind,
        subtitle: issue ? `Error: ${issue}` : summary || def?.group,
        badge: nodeRun ? `${Math.round(nodeRun.ms)}ms` : def?.group?.slice(0, 3).toUpperCase(),
        accentTone: issue || !def ? 'alert' : toneOf(def.outputs[0]?.type),
        x: node.x,
        y: node.y,
        isEntry: def?.isEntry,
        collapsed: node.params[COLLAPSED_KEY] === true,
        ...(def && bodyOf ? bodyOf(def, nodeRun) : { bodyHeight: 28 }),
        width: def && nodeInputs(def, node.params).some(hasPortEditor) ? EDITOR_NODE_WIDTH : undefined,
        inputs: def
          ? inputPorts(def, node).flatMap<GraphPort>((i) => {
              const { parts, unfolded, shown } = shownInputParts(node, i)
              // A wire into the whole input replaces its inline value, so its field goes (a part wire leaves the other parts).
              const wired = graph.edges.some((e) => e.toNodeId === node.id && wireTarget(lookup, graph, e) === i.id)
              const row: GraphPort = {
                id: i.id,
                label: i.label,
                hint: i.hint,
                section: i.section,
                tone: toneOf(i.type),
                flow: flowOf(i.type),
                removable: added(node).has(i.id),
                preset: i.default !== undefined || i.stored !== undefined || !!i.optional,
                exposed: exposedPorts(node.params).includes(i.id),
                expandable: parts.length > 0,
                expanded: unfolded,
                editor:
                  hasPortEditor(i) && !wired ? (
                    <InlinePortEditor spec={i} value={node.params[inlineKey(i.id)]} onChange={(raw) => setInline(node.id, i.id, raw)} />
                  ) : undefined
              }
              return [row, ...shown.map((p) => ({ id: p.id, label: p.label, section: i.section, tone: toneOf(p.type), child: true }))]
            })
          : wiredPorts(graph.edges.filter((e) => e.toNodeId === node.id).map((e) => e.toPort)),
        addInputLabel: def?.variadic?.addLabel,
        ...(def ? settingsFold(def, node) : {}),
        outputs: def ? outputRows(def, node, nodeRun?.outputs) : wiredPorts(graph.edges.filter((e) => e.fromNodeId === node.id).map((e) => e.fromPort)),
        data: node
      }
    }
  }, [graph, run, lookup, setInline, bodyOf])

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
  const patchNode = useCallback(
    (nodeId: string, update: (n: N) => N) => setGraph((prev) => ({ ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? update(n) : n)) })),
    [setGraph]
  )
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
      setGraph((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n
          const params = { ...n.params, [ADDED_INPUTS_KEY]: stringList(n.params[ADDED_INPUTS_KEY]).filter((id) => id !== portId) }
          delete params[inlineKey(portId)]
          return { ...n, params }
        }),
        edges: prev.edges.filter((e) => !(e.toNodeId === nodeId && splitPort(e.toPort ?? '')[0] === portId))
      })),
    [setGraph]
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
    (nodeId: string) => patchNode(nodeId, (n) => ({ ...n, params: { ...n.params, [SETTINGS_OPEN_KEY]: n.params[SETTINGS_OPEN_KEY] !== true } })),
    [patchNode]
  )
  const extraNodeMenuItems = useCallback(
    (item: GraphNodeItem<N>, selection: readonly string[]): MenuItem[] => {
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
      return [...pasteItems, ...fixes, ...foldItems]
    },
    [problems, applyFix, onToggleFold, copiedPort, matchingSelectedTargets, setInlineMany]
  )

  const extraPortMenuItems = useCallback(
    (item: GraphNodeItem<N>, port: GraphPort, side: 'in' | 'out', selection: readonly string[]): MenuItem[] => {
      if (side !== 'in' || port.child) return []
      const node = graph.nodes.find((n) => n.id === item.id)
      const def = node ? lookup.get(node.kind) : undefined
      const spec = node && def ? nodeInputs(def, node.params).find((p) => p.id === port.id) : undefined
      if (!node || !spec || !hasPortEditor(spec)) return []

      const items: MenuItem[] = [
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
    [graph.nodes, lookup, copiedPort, canPastePort, setInline, matchingSelectedTargets, setInlineMany]
  )

  const editorEdges = useMemo(
    () => graph.edges.map((e) => ({ id: e.id, fromNodeId: e.fromNodeId, fromPort: e.fromPort, toNodeId: e.toNodeId, toPort: e.toPort })),
    [graph.edges]
  )
  const entryNodeId = useMemo(() => graph.nodes.find((n) => lookup.get(n.kind)?.isEntry)?.id, [graph.nodes, lookup])

  const onMoveNodes = useCallback(
    (positions: Record<string, { x: number; y: number }>) =>
      setGraph(
        (prev) => ({ ...prev, nodes: prev.nodes.map((n) => (positions[n.id] ? { ...n, x: positions[n.id].x, y: positions[n.id].y } : n)) }),
        'Move nodes',
        `move:${Object.keys(positions).sort().join(',')}`
      ),
    [setGraph]
  )

  const onConnect = useCallback(
    (fromNodeId: string, fromPort: string, toNodeId: string, toPort?: string) => {
      if (fromNodeId === toNodeId) return
      setGraph((prev) => {
        const targetNode = prev.nodes.find((n) => n.id === toNodeId)
        const targetDef = targetNode ? lookup.get(targetNode.kind) : undefined
        const firstInput = targetDef && targetNode ? nodeInputs(targetDef, targetNode.params)[0]?.id : undefined
        const resolvedToPort = toPort ?? firstInput
        const exists = prev.edges.some((e) => e.fromNodeId === fromNodeId && e.fromPort === fromPort && e.toNodeId === toNodeId && e.toPort === resolvedToPort)
        if (exists) return prev
        // Each input takes one wire: a new wire into it replaces the one there.
        const filtered = resolvedToPort ? prev.edges.filter((e) => !(e.toNodeId === toNodeId && (e.toPort ?? firstInput) === resolvedToPort)) : prev.edges
        return { ...prev, edges: [...filtered, { id: newId('e'), fromNodeId, fromPort, toNodeId, toPort: resolvedToPort }] }
      })
    },
    [setGraph, lookup]
  )

  const onDisconnect = useCallback((edgeId: string) => setGraph((prev) => ({ ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) })), [setGraph])

  const onAddNode = useCallback(
    (kind: string, at: { x: number; y: number }, autoConnectFrom?: { fromNodeId: string; fromPort: string }) => {
      const def = lookup.get(kind)
      const id = newId('n')
      const saved = nodeDefaults[kind] ?? {}
      const nextNode = { id, kind, x: Math.round(at.x), y: Math.round(at.y), params: def ? nodeParams(def, saved) : { ...saved } } as N
      const firstInput = def ? nodeInputs(def, nextNode.params)[0] : undefined
      setGraph((prev) => ({
        ...prev,
        nodes: [...prev.nodes, nextNode],
        edges:
          autoConnectFrom && firstInput
            ? [...prev.edges, { id: newId('e'), fromNodeId: autoConnectFrom.fromNodeId, fromPort: autoConnectFrom.fromPort, toNodeId: id, toPort: firstInput.id }]
            : prev.edges
      }))
      onSelectNode(id)
      return id
    },
    [lookup, nodeDefaults, setGraph, onSelectNode]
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
    selectedNodeId,
    onSelectNode,
    onMoveNodes,
    onConnect,
    canConnect,
    onDisconnect,
    onAddNode,
    onDeleteNodes,
    extraNodeMenuItems,
    extraPortMenuItems,
    onAddInput,
    onToggleFold,
    onSetCollapsed,
    onTogglePortExposed,
    onRemoveInput,
    onTogglePortExpand,
    clipboard
  }

  return { editorProps, problems, applyFix, patchNode, typesLine, selected }
}
