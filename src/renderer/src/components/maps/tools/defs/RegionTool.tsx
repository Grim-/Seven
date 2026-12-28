import { SPACE_TOOLS } from '../toolFamilies'
import { RegionPicture } from '../toolPictures'
import { Layers, Waves } from 'lucide-react'
import { MapCells } from '@shared/game/cells/MapCells'
import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import type { ToolPaletteSection } from '../toolPalette'

type Props = ToolProps<AtlasToolContext, Record<string, never>>

/** Names a new region and paints its territory. */
export class RegionTool extends AtlasTool {
  readonly id = 'region'
  readonly label = 'Region'
  readonly icon = 'Compass'
  readonly group = 'space'
  readonly family = SPACE_TOOLS
  readonly picture = <RegionPicture />
  readonly mode = 'one-shot' as const

  readonly description = 'Drop or paint a Land/Water Voronoi Region.'
  readonly order = 20
  readonly cellLook = 'clear' as const

  defaultOptions(): Record<string, never> {
    return {}
  }

  run({ ctx }: Props): void {
    ctx.startCreateRegion()
  }

  palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'regions', label: 'Regions', icon: <Layers />, count: Object.keys(ctx.regions).length, subFilters: ['Tools', 'Regions'] },
      order: 30,
      items: [
        {
          id: 'reg-new',
          label: 'New Region',
          subFilter: 'Tools',
          badge: 'PAINT',
          description: 'Name a region and paint its territory on the map.',
          art: <Layers className="h-7 w-7 text-secondary-ink" />,
          onPick: () => ctx.startCreateRegion()
        },
        {
          id: 'voronoi-toggle',
          label: ctx.showVoronoi ? 'Hide Voronoi' : 'Show Voronoi',
          subFilter: 'Tools',
          badge: ctx.showVoronoi ? 'ON' : 'OFF',
          description: 'Toggle Land & Water Voronoi Region overlays.',
          active: ctx.showVoronoi,
          art: <Layers className="h-7 w-7 text-accent-soft" />,
          onPick: () => ctx.toggleVoronoi()
        },
        ...Object.entries(ctx.regions).map(([key, rec]) => {
          const cells = MapCells.of(ctx.map).withData(ctx.use.cellRegions, key)
          const isSea = cells.length > 0 && cells.every((cell) => cell.domain === 'water')
          return {
            id: `r-${key}`,
            label: String(rec?.Name || key),
            subFilter: 'Regions',
            badge: cells.length + ' cells',
            description: 'Inspect this Region or edit its territory.',
            active: ctx.selectedRegion === key,
            art: isSea ? <Waves className="h-6 w-6 text-tint-cyan" /> : <Layers className="h-6 w-6 text-secondary-ink" />,
            onPick: () => {
              ctx.selectRegion(key)
              if (cells.length) ctx.panTo(cells[0].outline[0])
            }
          }
        })
      ]
    }
  }
}

registerCanvasTool(new RegionTool())
