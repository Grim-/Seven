import { LOGIC_TOOLS } from '../toolFamilies'
import { LinkPicture } from '../toolPictures'
import { Cable, Zap } from 'lucide-react'
import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { LinkDrawLayer, type LinkToolOptions } from '../layers/LinkDrawLayer'
import { MapTool, type MapToolContext } from '../MapTool'
import type { ToolPaletteSection } from '../toolPalette'

type Props = ToolProps<MapToolContext, LinkToolOptions>

/** Wires a source prop or trigger to a destination across both Map Studio blueprints and World Studio maps. */
export class LinkTool extends MapTool<LinkToolOptions> {
  readonly id = 'link'
  readonly label = 'Link'
  readonly icon = 'Cable'
  readonly group = 'logic'
  readonly family = LOGIC_TOOLS
  readonly picture = <LinkPicture />
  readonly mode = 'armed' as const
  readonly holds: keyof LinkToolOptions = 'from'
  readonly shortcut = 'L'
  readonly description = 'Wire a source prop or trigger to a destination: click both ends, or drag from source to target.'
  readonly order = 70
  readonly linksThings = true

  defaultOptions(): LinkToolOptions {
    return { from: null }
  }

  override canvas(props: Props) {
    return <LinkDrawLayer {...props} />
  }

  override status({ ctx, opts }: Props): string {
    return opts.from
      ? `Link from ${ctx.linkName(opts.from)} → click destination prop or trigger (Right-click lets go)`
      : 'Click or drag from a source prop or trigger to wire a link'
  }

  override palette({ ctx }: Props): ToolPaletteSection {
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
