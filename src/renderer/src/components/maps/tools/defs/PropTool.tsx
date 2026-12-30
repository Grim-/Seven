import { mapCenter } from '@shared/maps'
import { PLACE_TOOLS } from '../toolFamilies'
import { PropPicture } from '../toolPictures'
import { Box, ImagePlus } from 'lucide-react'
import { PREDEFINED_OBJECTS } from '@shared/game/predefinedObjects'
import { Button } from '../../../ui'
import { registerCanvasTool, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { PropThumb } from '../../PropThumb'
import { MapTool, type MapToolContext } from '../MapTool'
import type { ToolPaletteSection } from '../toolPalette'
import { PROP_BRUSH, type PropBrushOptions } from '../brushes/PropBrush'
import { ScatterBrushLayer } from '../brushes/ScatterBrushLayer'
import { BrushStatus } from '../brushes/BrushStatus'
import { BrushToolPanel } from '../brushes/BrushToolPanel'

type Props = ToolProps<MapToolContext, PropBrushOptions>

/** Paints props with the prop brush: a click drops one, a drag fills the brush with the mix, Shift-drag erases. */
export class PropTool extends MapTool<PropBrushOptions> {
  readonly id = 'prop'
  readonly label = 'Prop'
  readonly icon = 'Box'
  readonly group = 'place'
  readonly family = PLACE_TOOLS
  readonly picture = <PropPicture />
  readonly mode = 'stroke' as const
  readonly shortcut = 'O'
  readonly description = 'Paint props: click drops one, drag fills the brush, Shift-drag erases. Tab opens the palette; Q / E turn, F flips.'
  readonly order = 40
  readonly optionsSlate: ToolSlate | null = { tag: 'PROPS', storage: 'brush-tool', width: 540, minWidth: 480, corner: 'top-right' }
  readonly keys: readonly ToolKey<PropBrushOptions>[] = [
    { id: 'turnLeft', key: 'Q', label: 'Turn left', whileActive: true, opts: (o) => ({ rotation: (o.rotation + 345) % 360, randomRotation: false }) },
    { id: 'turnRight', key: 'E', label: 'Turn right', whileActive: true, opts: (o) => ({ rotation: (o.rotation + 15) % 360, randomRotation: false }) },
    { id: 'flip', key: 'F', label: 'Flip', whileActive: true, opts: (o) => ({ flip: !o.flip }) }
  ]

  get brush() {
    return PROP_BRUSH
  }
  readonly keeps: readonly (keyof PropBrushOptions)[] = ['placeMode', 'mix', 'size', 'spacing', 'scale', 'rotation', 'randomRotation', 'alignToLine', 'flip']

  defaultOptions(): PropBrushOptions {
    return { placeMode: 'scatter', mix: [], size: 3, spacing: 1, scale: [1, 1], rotation: 0, randomRotation: false, alignToLine: false, flip: false }
  }

  letGo({ opts }: Props): Partial<PropBrushOptions> | null {
    return opts.mix.length ? { mix: [] } : null
  }

  canvas(props: Props) {
    return <ScatterBrushLayer brush={PROP_BRUSH} {...props} />
  }

  /** Its props on the left, the brush on the right, in its own Slate the moment it is picked, so nothing opens where you paint. */
  options(props: Props) {
    return <BrushToolPanel tool={this} brush={PROP_BRUSH} props={props} />
  }

  status({ ctx, opts }: Props) {
    return <BrushStatus holding={PROP_BRUSH.holding(ctx, opts)} what="props" keys={false} />
  }

  palette(props: Props): ToolPaletteSection {
    const { ctx, opts } = props
    const picked = (value: string) => ctx.isActive(this.id) && opts.mix.some((m) => m.value === value)
    const pick = (value: string) => ctx.pickTool(this.id, { mix: [{ value, share: 1 }] })
    return {
      category: {
        id: 'props',
        label: 'Props',
        icon: <Box />,
        count: ctx.libraryObjects.length + PREDEFINED_OBJECTS.length,
        subFilters: ['Library', 'Containers', 'Doors & Portals', 'Interactables', 'Environment']
      },
      order: 20,
      controls: <BrushStatus holding={PROP_BRUSH.holding(ctx, opts)} what="props" />,
      items: [
        ...ctx.libraryObjects.map((o) => ({
          id: `lib-${o.id}`,
          label: o.name,
          subFilter: 'Library',
          badge: o.collision ? undefined : 'WALK',
          description: o.description || 'A map object from your library. Pick it, then paint it on the map.',
          active: picked(`library:${o.id}`),
          art: <PropThumb image={o.image} name={o.name} sizeClass="h-11 w-11" />,
          previewArt: <PropThumb image={o.image} name={o.name} sizeClass="h-12 w-12" />,
          onPick: () => pick(`library:${o.id}`)
        })),
        ...PREDEFINED_OBJECTS.map((o) => ({
          id: `pre-${o.id}`,
          label: o.name,
          subFilter: o.category,
          badge: o.collision ? undefined : 'WALK',
          description: `${o.description} Pick it, then paint it on the map.`,
          active: picked(`built-in:${o.id}`),
          art: <PropThumb image={o.image} name={o.name} sizeClass="h-11 w-11" />,
          previewArt: <PropThumb image={o.image} name={o.name} sizeClass="h-12 w-12" />,
          onPick: () => pick(`built-in:${o.id}`)
        })),
        {
          id: 'prop-custom-img',
          label: 'Custom Art',
          subFilter: 'Library',
          badge: '+',
          description: 'Pick any image asset from your library and drop it as a new Prop Template.',
          art: <ImagePlus className="h-7 w-7 text-accent" />,
          onPick: () => ctx.addCustomProp()
        }
      ],
      trailing: (
        <Button size="sm" variant="ghost" onClick={() => ctx.askObjectAt(mapCenter(ctx.map))}>
          Full Modal…
        </Button>
      )
    }
  }
}

registerCanvasTool(new PropTool())
