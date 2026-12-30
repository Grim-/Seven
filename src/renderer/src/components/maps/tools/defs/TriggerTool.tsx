import { Zap } from 'lucide-react'
import { smallestAt, type Point, type ShapeKind } from '@shared/shapes'
import { LOGIC_TOOLS } from '../toolFamilies'
import { BoxShapePicture, OutlineShapePicture, TriggerPicture } from '../toolPictures'
import { registerCanvasTool, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { PictureSection, PictureTiles, type PictureChoice } from '../../../canvasEditor/PictureGrid'
import { closedOutline, ShapeDrawLayer } from '../layers/ShapeDrawLayer'
import { MapTool, type MapToolContext } from '../MapTool'
import type { ToolPaletteSection } from '../toolPalette'

interface TriggerToolOptions {
  shape: ShapeKind
  /** The outline's corners clicked so far. */
  corners: Point[]
}

type Props = ToolProps<MapToolContext, TriggerToolOptions>

const SHAPES: PictureChoice<ShapeKind>[] = [
  { value: 'box', label: 'Box', picture: <BoxShapePicture />, hint: 'Drag a box' },
  { value: 'outline', label: 'Outline', picture: <OutlineShapePicture />, hint: 'Click each corner; click the first corner, double-click or Enter to close · Backspace takes a corner back' }
]

/** Draws Trigger Zones on the map (shared across Map Studio blueprints and World Studio maps). */
export class TriggerTool extends MapTool<TriggerToolOptions> {
  readonly id = 'trigger'
  readonly label = 'Trigger'
  readonly icon = 'Zap'
  readonly group = 'logic'
  readonly family = LOGIC_TOOLS
  readonly picture = <TriggerPicture />
  readonly mode = 'armed' as const
  readonly shortcut = 'T'
  readonly description = 'Draw Trigger Zones on the map; stays active to draw several (Right-click or Esc leaves).'
  readonly order = 60
  readonly optionsSlate: ToolSlate | null = { tag: 'TRIGGER', storage: 'active-tool', width: 320, corner: 'top-right' }
  readonly keys: readonly ToolKey<TriggerToolOptions, MapToolContext>[] = [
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
      }
    },
    { id: 'cornerBack', key: 'Backspace', label: 'Take the last corner back', whileActive: true, overridesAny: true, opts: (o) => ({ corners: o.corners.slice(0, -1) }) }
  ]

  readonly keeps: readonly (keyof TriggerToolOptions)[] = ['shape']

  defaultOptions(): TriggerToolOptions {
    return { shape: 'box', corners: [] }
  }

  override letGo({ opts }: Props): Partial<TriggerToolOptions> | null {
    return opts.corners.length > 0 ? { corners: [] } : null
  }

  override canvas({ ctx, opts, setOpts }: Props) {
    return (
      <ShapeDrawLayer
        host={ctx}
        kind={opts.shape}
        corners={opts.corners}
        onCorners={(corners) => setOpts({ corners })}
        onDrawn={(form) => {
          ctx.addTrigger(form)
        }}
        onClick={(at) => {
          const zone = smallestAt(Object.fromEntries((ctx.map.triggers ?? []).map((t) => [t.id, t.shape])), at)
          if (zone) ctx.pickTrigger(zone)
        }}
      />
    )
  }

  override options({ opts, setOpts }: Props) {
    return (
      <PictureSection title="Shape">
        <PictureTiles choices={SHAPES} value={opts.shape} onPick={(shape) => setOpts({ shape, corners: [] })} />
      </PictureSection>
    )
  }

  override status({ opts }: Props): string {
    return opts.shape === 'box'
      ? 'Drag a box for a trigger zone, or click one to open it (Right-click leaves)'
      : 'Click the zone’s corners; click the first corner or press Enter to close'
  }

  override palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'triggers', label: 'Triggers', icon: <Zap /> },
      order: 50,
      items: [
        {
          id: 'trig-add',
          label: 'Draw Trigger',
          badge: 'ZONE',
          description: 'Draw a Storyboard or signal trigger zone on the map, then configure what it fires in its inspector.',
          active: ctx.isActive(this.id),
          art: <Zap className="h-7 w-7 text-accent" />,
          onPick: () => ctx.pickTool(this.id)
        }
      ]
    }
  }
}

registerCanvasTool(new TriggerTool())
