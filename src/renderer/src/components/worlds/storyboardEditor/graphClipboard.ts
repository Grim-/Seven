import { create } from 'zustand'
import type { StoryEdge, StoryNode } from '@shared/game/storyboards'

export interface GraphClipboardPayload {
  nodes: StoryNode[]
  edges: StoryEdge[]
  sourceBoardId: string
  /** Top-left bounding box origin of the copied nodes for relative offset placement. */
  origin: { x: number; y: number }
}

interface GraphClipboardState {
  payload: GraphClipboardPayload | null
  pasteCount: number
  copySelection: (
    allNodes: readonly StoryNode[],
    allEdges: readonly StoryEdge[],
    selectedIds: readonly string[],
    sourceBoardId: string
  ) => { nodeCount: number; edgeCount: number }
  buildPaste: (atWorld?: { x: number; y: number } | null) => {
    nodes: StoryNode[]
    edges: StoryEdge[]
  } | null
}

function deepClone<T>(v: T): T {
  return structuredClone(v)
}

export const useGraphClipboard = create<GraphClipboardState>((set, get) => ({
  payload: null,
  pasteCount: 0,

  copySelection: (allNodes, allEdges, selectedIds, sourceBoardId) => {
    const idSet = new Set(selectedIds)
    const picked = allNodes.filter((n) => idSet.has(n.id))
    if (!picked.length) return { nodeCount: 0, edgeCount: 0 }
    const internalEdges = allEdges.filter((e) => idSet.has(e.fromNodeId) && idSet.has(e.toNodeId))
    const minX = Math.min(...picked.map((n) => n.x))
    const minY = Math.min(...picked.map((n) => n.y))
    set({
      payload: {
        nodes: deepClone(picked),
        edges: deepClone(internalEdges),
        sourceBoardId,
        origin: { x: minX, y: minY }
      },
      pasteCount: 0
    })
    return { nodeCount: picked.length, edgeCount: internalEdges.length }
  },

  buildPaste: (atWorld) => {
    const { payload, pasteCount } = get()
    if (!payload || !payload.nodes.length) return null
    const nextCount = pasteCount + 1
    set({ pasteCount: nextCount })

    const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
    const idMap = new Map<string, string>()
    const dx = atWorld ? Math.round(atWorld.x - payload.origin.x) : 44 * nextCount
    const dy = atWorld ? Math.round(atWorld.y - payload.origin.y) : 44 * nextCount

    const nodes: StoryNode[] = payload.nodes.map((orig, idx) => {
      const nextId = `${orig.kind}_${stamp}_${idx}`
      idMap.set(orig.id, nextId)
      return {
        ...deepClone(orig),
        id: nextId,
        x: Math.round(orig.x + dx),
        y: Math.round(orig.y + dy)
      }
    })

    const edges: StoryEdge[] = payload.edges
      .map((e, idx) => {
        const fromNodeId = idMap.get(e.fromNodeId)
        const toNodeId = idMap.get(e.toNodeId)
        if (!fromNodeId || !toNodeId) return null
        return {
          ...deepClone(e),
          id: `e_${stamp}_${idx}`,
          fromNodeId,
          toNodeId
        }
      })
      .filter((e): e is StoryEdge => e !== null)

    return { nodes, edges }
  }
}))
