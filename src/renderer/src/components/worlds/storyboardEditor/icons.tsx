import type { ReactNode } from 'react'
import { builtinBoardNode, type StoryNodeCategory } from '@shared/game/storyboards'
import { NamedIcon } from '../../ui'

export const CATEGORY_GROUP_LABEL: Record<StoryNodeCategory, string> = {
  composite: 'Composites',
  decorator: 'Decorators',
  condition: 'Conditions',
  leaf: 'Leafs'
}

/** A built-in node's icon: its class's `icon`. */
export function nodeIcon(kind: string): ReactNode {
  const icon = builtinBoardNode(kind)?.icon
  return icon ? <NamedIcon name={icon} className="h-3.5 w-3.5" /> : undefined
}
