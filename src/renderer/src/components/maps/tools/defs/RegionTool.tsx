import { Layers, Waves } from 'lucide-react'
import { MapCells } from '@shared/game/cells/MapCells'
import { placeName } from '@shared/world'
import { registerCanvasTool, type ToolFix, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import { BrushPaletteBody } from '../brushes/BrushPaletteBody'
import { BrushStatus } from '../brushes/BrushStatus'
import { REGION_BRUSH, type RegionBrushOptions } from '../brushes/RegionBrush'
import { cellsFix, cellsNotice } from '../cellTools'
import { RegionPaintLayer } from '../layers/RegionPaintLayer'
import { SPACE_TOOLS } from '../toolFamilies'
import type { ToolPaletteSection } from '../toolPalette'
import { RegionPicture } from '../toolPictures'

type Props = ToolProps<AtlasToolContext, RegionBrushOptions>

/** Paints Land and Sea Voronoi Regions directly on the live World Studio canvas. */
export class RegionTool extends AtlasTool<RegionBrushOptions> {
  readonly id = 'region'
  readonly label = 'Region'
  readonly icon = 'Compass'
  readonly group = 'space'
  readonly family = SPACE_TOOLS
  readonly picture = <RegionPicture />
  readonly mode = 'stroke' as const
  readonly holds: keyof RegionBrushOptions = 'region'
  readonly shortcut = 'R'
  readonly description = 'Paint, flood-fill, or erase Land and Sea Voronoi Regions directly on the map. Shift-drag erases; Ctrl-wheel resizes.'
  readonly order = 20
  readonly cellLook = 'cells' as const
  readonly optionsSlate: ToolSlate | null = { tag: 'REGIONS', storage: 'active-tool', width: 380, corner: 'top-right' }

  get brush() {
    return REGION_BRUSH
  }
  readonly keeps: readonly (keyof RegionBrushOptions)[] = ['mode', 'size']
  readonly keepsHere: readonly (keyof RegionBrushOptions)[] = ['region']

  defaultOptions(): RegionBrushOptions {
    return { region: null, pending: null, mode: 'claim', size: 1 }
  }

  override letGo({ opts }: Props): Partial<RegionBrushOptions> | null {
    if (opts.pending) return { pending: null, region: null }
    return opts.region ? { region: null } : null
  }

  override atCell({ ctx, opts }: Props, cell: string): Partial<RegionBrushOptions> | null {
    const owner = ctx.use.cellRegions?.[cell] ?? ctx.selectedRegion ?? opts.region ?? null
    return { region: owner, pending: null }
  }

  override canvas(props: Props) {
    return <RegionPaintLayer {...props} />
  }

  override options(props: Props) {
    return <BrushPaletteBody brush={REGION_BRUSH} props={props} pickedRow={this.optionsSlate !== null} />
  }

  override notice({ ctx }: Props): string | null {
    return cellsNotice(ctx)
  }

  override fix({ ctx }: Props): ToolFix | null {
    return cellsFix(ctx)
  }

  override status({ ctx, opts }: Props) {
    if (!MapCells.of(ctx.map).any) return 'This map has no cells: click Make cells to create them'
    return <BrushStatus holding={REGION_BRUSH.holding(ctx, opts)} what="a region (or + New)" />
  }

  override palette({ ctx, opts }: Props): ToolPaletteSection {
    return {
      category: { id: 'regions', label: 'Regions', icon: <Layers />, count: Object.keys(ctx.regions).length, subFilters: ['Tools', 'Regions'] },
      order: 30,
      items: [
        {
          id: 'reg-new',
          label: 'New Region',
          subFilter: 'Tools',
          badge: 'PAINT',
          description: 'Name a region and paint its territory live on the map.',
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
        ...Object.keys(ctx.regions).map((key) => {
          const cells = MapCells.of(ctx.map).withData(ctx.use.cellRegions, key)
          const isSea = cells.length > 0 && cells.every((cell) => cell.domain === 'water')
          return {
            id: `r-${key}`,
            label: placeName(ctx.regions, key),
            subFilter: 'Regions',
            badge: `${cells.length} cells`,
            description: 'Paint or inspect this Region on the canvas.',
            active: (ctx.isActive(this.id) && opts.region === key) || ctx.selectedRegion === key,
            art: isSea ? <Waves className="h-6 w-6 text-tint-cyan" /> : <Layers className="h-6 w-6 text-secondary-ink" />,
            onPick: () => {
              ctx.selectRegion(key)
              ctx.pickTool(this.id, { region: key, pending: null })
              if (cells.length) ctx.panTo(cells[0]!.outline[0]!)
            }
          }
        })
      ]
    }
  }
}

registerCanvasTool(new RegionTool())
