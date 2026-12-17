import { builtinBoardNode, type StoryNode } from '@shared/game/storyboards'

type NodeData = Record<string, unknown>

export function dynamicAddOutputLabel(node: StoryNode): string | undefined {
  const builtin = builtinBoardNode(node.kind)
  if (builtin) return builtin.addOutputLabel?.(node.data as NodeData)
  return undefined
}

export function buildDynamicOutputAddition(
  node: StoryNode
): { dataPatch: Partial<StoryNode['data']>; newPortId: string } | null {
  const builtin = builtinBoardNode(node.kind)
  if (builtin) return builtin.addOutput?.(node.data as NodeData) ?? null
  return null
}

export function buildDynamicOutputRemoval(
  node: StoryNode,
  portId: string
): { dataPatch: Partial<StoryNode['data']>; prunedPorts: string[] } | null {
  const builtin = builtinBoardNode(node.kind)
  if (builtin) return builtin.removeOutput?.(node.data as NodeData, portId) ?? null
  return null
}

export function isPortRemovable(node: StoryNode, portId: string): boolean {
  const builtin = builtinBoardNode(node.kind)
  if (builtin) return builtin.canRemoveOutput?.(node.data as NodeData, portId) ?? false
  return false
}
