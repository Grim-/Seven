import type { ComponentType, ReactNode } from 'react'
import { Images, Sparkles } from 'lucide-react'
import type { DataStudioId } from '../../lib/openDataStudio'
import { SpriteLibraryPage } from '../SpriteLibraryPage'
import { VfxView } from '../VfxView'

export interface DataStudio {
  id: DataStudioId
  label: string
  icon: ReactNode
  /** The module that has to be on for it to show. */
  module?: string
  /** Drawn in the Data view's main pane, beside the list of kinds. */
  Component: ComponentType
  tooltip: string
}

export const DATA_STUDIOS: DataStudio[] = [
  { id: 'vfx', label: 'VFX Studio', icon: <Sparkles className="h-3.5 w-3.5" />, module: 'vfx', Component: VfxView, tooltip: 'Build and preview visual effects' },
  { id: 'sprites', label: 'Sprite Studio', icon: <Images className="h-3.5 w-3.5" />, module: 'vfx', Component: SpriteLibraryPage, tooltip: 'Browse sprites and slice non-destructive sprite & tileset atlases' }
]
