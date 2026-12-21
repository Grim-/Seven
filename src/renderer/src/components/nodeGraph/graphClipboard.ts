import { create } from 'zustand'

/** The least a node needs to be copied: an id and a position. */
export interface ClipboardNode {
  id: string
  x: number
  y: number
}

/** The least a wire needs to be copied: an id and the two nodes it joins. */
export interface ClipboardEdge {
  id: string
  fromNodeId: string
  toNodeId: string
}

interface ClipboardPayload {
  /** Which kind of graph the nodes came from (one editor's nodes never paste into another). */
  scope: string
  nodes: ClipboardNode[]
  edges: ClipboardEdge[]
  /** Top-left of the copied nodes, for placing a paste. */
  origin: { x: number; y: number }
}

export interface PortValueClipboard {
  /** Source port id (e.g. 'size', 'biome', 'roughness'). Used to match the same property across multi-selected nodes. */
  portId: string
  /** Human-readable label of the copied property (e.g. 'Size'). */
  label: string
  /** Registered graph type id of the source port (e.g. 'vec2', 'float', 'biome'). */
  typeId: string
  /** Cloned stored inline value ready for `setInline`. */
  value: unknown
}

interface GraphClipboardState {
  payload: ClipboardPayload | null
  pasteCount: number
  portValue: PortValueClipboard | null
}

/** The one node clipboard every node editor shares (copies stay apart per `scope`). */
export const useGraphClipboard = create<GraphClipboardState>(() => ({ payload: null, pasteCount: 0, portValue: null }))

/** Copies a single node input property's value so it can be pasted onto any compatible port or matching ports across selected nodes. */
export function copyPortValue(entry: PortValueClipboard): void {
  useGraphClipboard.setState({
    portValue: {
      portId: entry.portId,
      label: entry.label,
      typeId: entry.typeId,
      value: structuredClone(entry.value)
    }
  })
}

/** Copies the picked nodes and the wires between them. */
export function copyGraphNodes<N extends ClipboardNode, E extends ClipboardEdge>(
  scope: string,
  allNodes: readonly N[],
  allEdges: readonly E[],
  ids: readonly string[]
): { nodeCount: number; edgeCount: number } {
  const idSet = new Set(ids)
  const picked = allNodes.filter((n) => idSet.has(n.id))
  if (!picked.length) return { nodeCount: 0, edgeCount: 0 }
  const internal = allEdges.filter((e) => idSet.has(e.fromNodeId) && idSet.has(e.toNodeId))
  useGraphClipboard.setState({
    payload: {
      scope,
      nodes: structuredClone(picked),
      edges: structuredClone(internal),
      origin: { x: Math.min(...picked.map((n) => n.x)), y: Math.min(...picked.map((n) => n.y)) }
    },
    pasteCount: 0
  })
  return { nodeCount: picked.length, edgeCount: internal.length }
}

/**
 * Fresh copies of the clipboard's nodes and wires for `scope` (new ids, wires re-joined),
 * placed at `atWorld` or offset from the originals. `idMap` maps each copied node id to its new id.
 */
export function buildGraphPaste<N extends ClipboardNode, E extends ClipboardEdge>(
  scope: string,
  atWorld?: { x: number; y: number } | null
): { nodes: N[]; edges: E[]; idMap: Map<string, string> } | null {
  const { payload, pasteCount } = useGraphClipboard.getState()
  if (!payload || payload.scope !== scope || !payload.nodes.length) return null
  const count = pasteCount + 1
  useGraphClipboard.setState({ pasteCount: count })
  const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
  const dx = atWorld ? Math.round(atWorld.x - payload.origin.x) : 44 * count
  const dy = atWorld ? Math.round(atWorld.y - payload.origin.y) : 44 * count
  const idMap = new Map<string, string>()
  const nodes = payload.nodes.map((orig, idx) => {
    const id = `n_${stamp}_${idx}`
    idMap.set(orig.id, id)
    return { ...structuredClone(orig), id, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) } as N
  })
  const edges = payload.edges.flatMap((e, idx) => {
    const fromNodeId = idMap.get(e.fromNodeId)
    const toNodeId = idMap.get(e.toNodeId)
    return fromNodeId && toNodeId ? [{ ...structuredClone(e), id: `e_${stamp}_${idx}`, fromNodeId, toNodeId } as E] : []
  })
  return { nodes, edges, idMap }
}
