import type { ComponentType } from 'react'
import type { Storyboard, StoryNode, StoryNodeData } from '@shared/game/storyboards'
import type { CanvasHistory } from '../../canvasEditor'
import type { MenuItem } from '../../ui'

export interface NodeCardBodyProps {
  node: StoryNode
  activeBoard: Storyboard
  boardById: Map<string, Storyboard>
  agents: readonly { id: string; name?: string }[]
  updateNodeById: (id: string, patch: Partial<StoryNode>, dataPatch?: Partial<StoryNode['data']>) => void
}

/** What a node's footer, double-click and menu items can do in the board editor. */
export interface NodeCardFooterProps {
  node: StoryNode
  boardById: Map<string, Storyboard>
  openSubGraph: (targetBoardId: string) => void
  createAndLinkSubGraph: (node: StoryNode) => Promise<void>
  openSceneDirector?: (nodeId: string) => void
}

/** How a node kind's card looks on the board graph. */
export interface NodeCardDef {
  /** Card body; a kind with a scene preview shows the preview instead, a kind with neither shows its text. */
  Body?: ComponentType<NodeCardBodyProps>
  /** Card footer, shown only when `footerHeight` is above 0. */
  Footer?: ComponentType<NodeCardFooterProps>
  /** Body height in px (0 hides the body); unset uses the scene preview height or the graph default. */
  bodyHeight?: number
  footerHeight?: number
  /** Double-click; without it the node's settings open. */
  onOpen?: (props: NodeCardFooterProps) => void
  /** Right-click items at the top of the node's menu. */
  menuItemsTop?: (props: NodeCardFooterProps) => MenuItem[]
  /** Right-click items after Copy / Paste Properties. */
  menuItems?: (props: NodeCardFooterProps) => MenuItem[]
  /** A full-editor screen the node opens in place of the board. */
  Director?: ComponentType<NodeDirectorProps>
}

export interface NodeDirectorProps {
  worldId: string
  board: Storyboard
  node: StoryNode
  history?: CanvasHistory
  onPatchNode: (
    patch: Partial<StoryNode>,
    dataPatch?: Partial<StoryNodeData>,
    meta?: { label?: string; mergeKey?: string }
  ) => void
  onBack: () => void
}

const cards = new Map<StoryNode['kind'], NodeCardDef>()

export function registerNodeCard(kind: StoryNode['kind'], def: NodeCardDef): void {
  cards.set(kind, def)
}

export function getNodeCard(kind: StoryNode['kind']): NodeCardDef | undefined {
  return cards.get(kind)
}
