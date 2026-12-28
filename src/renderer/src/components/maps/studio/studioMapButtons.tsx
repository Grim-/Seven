import { Grid, Maximize2, Wand2 } from 'lucide-react'
import type { StudioSlateButtonItem } from '../../canvasEditor'
import type { AnyStudioMap } from './useStudioMap'

/** The bar buttons every map studio has: the tile grid, the map's size, and map mutators (Generate lives in the tool bar). */
export function studioMapButtons(
  studio: Pick<AnyStudioMap, 'showGrid' | 'setShowGrid' | 'sizeOpen' | 'setSizeOpen' | 'mutatorOpen' | 'setMutatorOpen' | 'generator' | 'openGenerator' | 'closeGenerator'>
): StudioSlateButtonItem[] {
  return [
    { id: 'grid', label: 'Grid', icon: <Grid />, title: 'Show the tile grid', active: studio.showGrid, group: 'view', onClick: () => studio.setShowGrid(!studio.showGrid) },
    { id: 'size', label: 'Size', icon: <Maximize2 />, title: 'Map size, tile grid and lining a picture up with it', active: studio.sizeOpen, group: 'blueprint', onClick: () => studio.setSizeOpen(!studio.sizeOpen) },
    { id: 'mutator', label: 'Mutate', icon: <Wand2 />, title: 'Run a Map Mutator on this map', active: studio.mutatorOpen, tone: 'cyan', group: 'actions', onClick: () => studio.setMutatorOpen(!studio.mutatorOpen) }
  ]
}
