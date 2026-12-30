import { Grid, ImagePlus, LayoutGrid, Maximize2, Wand2, Workflow } from 'lucide-react'
import type { StudioSlateButtonItem } from '../../canvasEditor'
import type { AnyStudioMap } from './useStudioMap'

/** The bar buttons every map studio has: tile grid, overview editor mode, map size, tilesets, the Mutate slate and the graph editor. */
export function studioMapButtons(
  studio: Pick<
    AnyStudioMap,
    | 'map'
    | 'showGrid'
    | 'setShowGrid'
    | 'overviewMode'
    | 'setOverviewMode'
    | 'sizeOpen'
    | 'setSizeOpen'
    | 'tilesetsOpen'
    | 'setTilesetsOpen'
    | 'mutateOpen'
    | 'setMutateOpen'
    | 'generator'
    | 'openGenerator'
    | 'leaveGenerator'
  >
): StudioSlateButtonItem[] {
  return [
    { id: 'grid', label: 'Grid', icon: <Grid />, title: 'Show the tile grid', active: studio.showGrid, group: 'map', onClick: () => studio.setShowGrid(!studio.showGrid) },
    {
      id: 'overview',
      label: 'Map Layout',
      icon: <LayoutGrid />,
      title: 'Expand or remove map sections and stamp large regions across the whole map',
      active: studio.overviewMode,
      tone: 'accent',
      group: 'map',
      onClick: () => studio.setOverviewMode(!studio.overviewMode)
    },
    { id: 'size', label: 'Size', icon: <Maximize2 />, title: 'Map size, tile grid and lining a picture up with it', active: studio.sizeOpen, group: 'map', onClick: () => studio.setSizeOpen(!studio.sizeOpen) },
    {
      id: 'tilesets',
      label: 'Tilesets',
      icon: <ImagePlus />,
      badge: studio.map.tilesets.length,
      title: 'Toggle Map Tilesets Slate (Overworld, Interior, Custom PNGs)',
      active: studio.tilesetsOpen,
      group: 'map',
      onClick: () => studio.setTilesetsOpen(!studio.tilesetsOpen)
    },
    {
      id: 'mutate',
      label: 'Mutate',
      icon: <Wand2 />,
      title: 'Change this map with a mutator recipe',
      active: studio.mutateOpen,
      tone: 'cyan',
      group: 'recipes',
      onClick: () => studio.setMutateOpen(!studio.mutateOpen)
    },
    {
      id: 'graph',
      label: 'Graph editor',
      icon: <Workflow />,
      title: 'Open the map graph editor',
      active: Boolean(studio.generator),
      group: 'recipes',
      onClick: () => (studio.generator ? studio.leaveGenerator() : studio.openGenerator())
    }
  ]
}
