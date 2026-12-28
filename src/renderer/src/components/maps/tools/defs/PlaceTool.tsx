import { SPACE_TOOLS } from '../toolFamilies'
import { PlacePicture } from '../toolPictures'
import { Layers, MapPin } from 'lucide-react'
import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import type { ToolPaletteSection } from '../toolPalette'

type Props = ToolProps<AtlasToolContext, Record<string, never>>

/** Picks artwork for a new place and places its entrance on the atlas. */
export class PlaceTool extends AtlasTool {
  readonly id = 'place'
  readonly label = 'Place'
  readonly icon = 'MapPin'
  readonly group = 'space'
  readonly family = SPACE_TOOLS
  readonly picture = <PlacePicture />
  readonly mode = 'one-shot' as const
  readonly shortcut = 'P'
  readonly description = 'Place a location or entrance directly on the map.'
  readonly order = 30
  readonly cellLook = 'clear' as const

  defaultOptions(): Record<string, never> {
    return {}
  }

  run({ ctx }: Props): void {
    ctx.startCreatePlace()
  }

  palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'regions', label: 'Regions', icon: <Layers />, count: Object.keys(ctx.places).length, subFilters: ['Tools', 'Places'] },
      order: 30,
      items: [
        {
          id: 'place-new',
          label: 'New Place',
          subFilter: 'Tools',
          badge: 'DRAW',
          description: 'Choose artwork and place an entrance on the Atlas.',
          art: <MapPin className="h-7 w-7 text-accent" />,
          onPick: () => ctx.startCreatePlace()
        },
        ...Object.entries(ctx.places).map(([key, rec]) => ({
          id: `p-${key}`,
          label: String(rec?.Name || key),
          subFilter: 'Places',
          badge: ctx.use.entrances?.[key] ? 'MAPPED' : undefined,
          description: 'Locate this Place and edit its entrances.',
          active: ctx.selectedPlace === key,
          art: <MapPin className="h-6 w-6 text-accent" />,
          onPick: () => ctx.selectPlace(key)
        }))
      ]
    }
  }
}

registerCanvasTool(new PlaceTool())
