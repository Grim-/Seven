import type { MouseEvent } from 'react'
import type { StoryNode } from '@shared/game/storyboards'
import { getNodePreview, hasNodePreview } from './preview/registry'
import { PreviewArtButton } from './preview/shared'

// Auto-discover every self-registering preview module
import.meta.glob('./preview/views/*.tsx', { eager: true })

export function isVisualDisplayNode(kind: StoryNode['kind']): boolean {
  return hasNodePreview(kind)
}

/**
 * Live WYSIWYG mini-stage preview showing what a display node will actually render
 * in Play View / Chat Stage — used both directly inside graph node cards and at the
 * top of the Node Inspector.
 */
export function StoryNodeVisualPreview({
  node,
  variant = 'node',
  onPickArt
}: {
  node: StoryNode
  variant?: 'node' | 'inspector'
  onPickArt?: (e: MouseEvent<HTMLButtonElement>) => void
}) {
  const def = getNodePreview(node.kind)
  if (!def) return null

  const isInspector = variant === 'inspector'
  const artButton =
    def.supportsArt && onPickArt ? (
      <PreviewArtButton hasImage={Boolean(node.data.image)} isInspector={isInspector} onPickArt={onPickArt} />
    ) : null

  const Preview = def.Component
  return <Preview node={node} isInspector={isInspector} artButton={artButton} />
}
