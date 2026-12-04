import type { ComponentType } from 'react'
import type { StoryNode } from '@shared/game/storyboards'
import type { NodePreviewProps } from './shared'

export interface NodePreviewDef {
  kind: StoryNode['kind']
  supportsArt?: boolean
  Component: ComponentType<NodePreviewProps>
}

const previews = new Map<StoryNode['kind'], NodePreviewDef>()

export function registerNodePreview(def: NodePreviewDef): void {
  previews.set(def.kind, def)
}

export function getNodePreview(kind: StoryNode['kind']): NodePreviewDef | undefined {
  return previews.get(kind)
}

export function hasNodePreview(kind: StoryNode['kind']): boolean {
  return previews.has(kind)
}
