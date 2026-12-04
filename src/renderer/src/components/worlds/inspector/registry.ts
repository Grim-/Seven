import type { ComponentType } from 'react'
import type { StoryNode } from '@shared/game/storyboards'
import type { NodeInspectorProps } from './shared'

const editors = new Map<StoryNode['kind'], ComponentType<NodeInspectorProps>>()

export function registerNodeInspector(kind: StoryNode['kind'], Component: ComponentType<NodeInspectorProps>): void {
  editors.set(kind, Component)
}

export function getNodeInspector(kind: StoryNode['kind']): ComponentType<NodeInspectorProps> | undefined {
  return editors.get(kind)
}