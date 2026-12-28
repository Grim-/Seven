import { LOGIC_TOOLS } from '../toolFamilies'
import { LinkPicture } from '../toolPictures'
import { Cable, Zap } from 'lucide-react'
import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import type { ToolPaletteSection } from '../toolPalette'

type Props = ToolProps<AtlasToolContext, Record<string, never>>

/** Wires a source prop or trigger to a destination: click both ends, or drag from one to the other. */
export class LinkTool extends AtlasTool {
  readonly id = 'link'
  readonly label = 'Link'
  readonly icon = 'Cable'
  readonly group = 'logic'
  readonly family = LOGIC_TOOLS
  readonly picture = <LinkPicture />
  readonly mode = 'armed' as const
  readonly shortcut = 'L'
  readonly description = 'Wire a source prop or trigger to a destination.'
  readonly order = 70
  readonly linksThings = true

  defaultOptions(): Record<string, never> {
    return {}
  }

  status(): string {
    return 'Click a source prop or trigger to start a link'
  }

  palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'triggers', label: 'Triggers', icon: <Zap /> },
      order: 50,
      items: [
        {
          id: 'trig-link',
          label: 'Wire Link',
          badge: 'LINK',
          description: 'Connect a prop or trigger source directly to a target prop or trigger.',
          active: ctx.isActive(this.id),
          art: <Cable className="h-7 w-7 text-tint-cyan" />,
          onPick: () => ctx.pickTool(this.id)
        }
      ]
    }
  }
}

registerCanvasTool(new LinkTool())
