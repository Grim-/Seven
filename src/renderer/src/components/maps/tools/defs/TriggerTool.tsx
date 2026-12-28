import { Zap } from 'lucide-react'
import type { Point, ShapeKind } from '@shared/shapes'
import { LOGIC_TOOLS } from '../toolFamilies'
import { BoxShapePicture, OutlineShapePicture, TriggerPicture } from '../toolPictures'
import { registerCanvasTool, type ToolKey, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { PictureSection, PictureTiles, type PictureChoice } from '../../../canvasEditor/PictureGrid'
import { closedOutline, ShapeDrawLayer } from '../layers/ShapeDrawLayer'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import type { ToolPaletteSection } from '../toolPalette'

interface TriggerToolOptions {
  shape: ShapeKind
  /** The outline's corners clicked so far. */
  corners: Point[]
}

type Props = ToolProps<AtlasToolContext, TriggerToolOptions>

const SHAPES: PictureChoice<ShapeKind>[] = [
  { value: 'box', label: 'Box', picture: <BoxShapePicture />, hint: 'Drag a box' },
  { value: 'outline', label: 'Outline', picture: <OutlineShapePicture />, hint: 'Click each corner; click the first corner, double-click or Enter to close · Backspace takes a corner back' }
]

/** Draws a Trigger Zone on the map, then opens its panel to set what it does. */
export class TriggerTool extends AtlasTool<TriggerToolOptions> {
  readonly id = 'trigger'
  readonly label = 'Trigger'
  readonly icon = 'Zap'
  readonly group = 'logic'
  readonly family = LOGIC_TOOLS
  readonly picture = <TriggerPicture />
  readonly mode = 'armed' as const
  readonly shortcut = 'T'
  readonly description = 'Draw a Trigger Zone, then set what it does in its panel.'
  readonly order = 60
  readonly keys: readonly ToolKey<TriggerToolOptions, AtlasToolContext>[] = [
    {
      id: 'closeOutline',
      key: 'Enter',
      label: 'Close the outline',
      whileActive: true,
      run: ({ ctx, opts, setOpts }) => {
        const form = closedOutline(opts.corners)
        if (!form) return
        setOpts({ corners: [] })
        ctx.addTrigger(form)
        ctx.done()
      }
    },
    { id: 'cornerBack', key: 'Backspace', label: 'Take the last corner back', whileActive: true, overridesAny: true, opts: (o) => ({ corners: o.corners.slice(0, -1) }) }
  ]

  defaultOptions(): TriggerToolOptions {
    return { shape: 'box', corners: [] }
  }

  canvas({ ctx, opts, setOpts }: Props) {
    return (
      <ShapeDrawLayer
        host={ctx}
        kind={opts.shape}
        corners={opts.corners}
        onCorners={(corners) => setOpts({ corners })}
        onDrawn={(form) => {
          ctx.addTrigger(form)
          ctx.done()
        }}
      />
    )
  }

  options({ opts, setOpts }: Props) {
    return (
      <PictureSection title="Shape">
        <PictureTiles choices={SHAPES} value={opts.shape} onPick={(shape) => setOpts({ shape, corners: [] })} />
      </PictureSection>
    )
  }

  status({ opts }: Props): string {
    return opts.shape === 'box' ? 'Drag a box for the trigger zone' : 'Click the zone’s corners; click the first one to close it'
  }

  palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'triggers', label: 'Triggers', icon: <Zap /> },
      order: 50,
      items: [
        {
          id: 'trig-add',
          label: 'Draw Trigger',
          badge: 'ZONE',
          description: 'Draw a Storyboard trigger zone on the World Atlas (portal, trap, shop, check, or linked Storyboard), then set it up in its panel.',
          active: ctx.isActive(this.id),
          art: <Zap className="h-7 w-7 text-accent" />,
          onPick: () => ctx.pickTool(this.id)
        }
      ]
    }
  }
}

registerCanvasTool(new TriggerTool())
