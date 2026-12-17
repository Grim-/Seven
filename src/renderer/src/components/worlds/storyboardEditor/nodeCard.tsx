import { STORY_NODE_BY_KIND } from '@shared/game/storyboards'
import { openArtMenu } from '../../play/stageVisuals'
import { getNodeCard, type NodeCardBodyProps, type NodeCardFooterProps } from '../inspector/cardRegistry'
import { isVisualDisplayNode, StoryNodeVisualPreview } from '../StoryNodeVisualPreview'

// Each node kind's card (body, footer, heights) is registered beside its inspector.
import.meta.glob('../inspector/editors/**/*.tsx', { eager: true })

/** A node's card body: its scene preview, else its registered body, else its text. */
export function NodeCardBody(props: NodeCardBodyProps) {
  const { node: n, activeBoard, updateNodeById } = props
  const d = n.data

  if (isVisualDisplayNode(n.kind)) {
    return (
      <StoryNodeVisualPreview
        node={n}
        variant="node"
        onPickArt={(e) =>
          openArtMenu(e, {
            title: `Backdrop — ${n.title}`,
            prompt: d.text || d.caption || `${activeBoard.title} — ${n.title}`,
            currentImage: d.image || null,
            onPicked: (assetId) => updateNodeById(n.id, {}, { image: assetId || undefined })
          })
        }
      />
    )
  }

  const Body = getNodeCard(n.kind)?.Body
  if (Body) return <Body {...props} />

  return (
    <p className="line-clamp-3 text-[10.5px] leading-snug text-dim">
      {d.text || d.caption || d.openingLine || d.directorNote || d.boardMessage || d.placeKey || STORY_NODE_BY_KIND[n.kind].description}
    </p>
  )
}

/** A node's card footer, when its kind registers one. */
export function NodeCardFooter(props: NodeCardFooterProps) {
  const Footer = getNodeCard(props.node.kind)?.Footer
  return Footer ? <Footer {...props} /> : null
}
