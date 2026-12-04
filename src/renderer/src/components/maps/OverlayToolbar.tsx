import { useEffect, type ReactNode } from 'react'
import {
  Box,
  Eraser,
  MapPin,
  MousePointer2,
  Paintbrush,
  Skull
} from 'lucide-react'
import { CanvasToolbar, useCanvasEditorStore, type CanvasToolDef } from '../canvasEditor'

export type MapTool = 'select' | 'paint' | 'erase' | 'shape' | 'object' | 'spawner'

const MAP_TEMPLATE_TOOLS: CanvasToolDef[] = [
  { id: 'select', label: 'Select', group: 'nav', shortcut: 'V', icon: <MousePointer2 /> },
  { id: 'paint', label: 'Paint', group: 'tiles', shortcut: 'B', icon: <Paintbrush />, cursor: 'crosshair' },
  { id: 'erase', label: 'Erase', group: 'tiles', shortcut: 'E', icon: <Eraser />, cursor: 'crosshair' },
  { id: 'shape', label: 'Zone', group: 'templates', shortcut: 'R', icon: <MapPin />, cursor: 'crosshair' },
  { id: 'object', label: 'Prop', group: 'templates', shortcut: 'O', icon: <Box />, cursor: 'crosshair' },
  { id: 'spawner', label: 'Spawner', group: 'templates', shortcut: 'C', icon: <Skull />, cursor: 'crosshair' }
]

interface OverlayToolbarProps {
  tool: MapTool
  onSelectTool: (tool: MapTool) => void
  optionsBar?: ReactNode
  dropdown?: ReactNode
  dropdownOpen?: boolean
}

/**
 * Single sleek movable/lockable Blueprint Map Editor toolbar.
 * Only renders a contextual `optionsBar` when the active tool actually needs sub-options
 * (Paint/Erase terrain brush, Zone shape mode, or Quick Prop card strip) — zero permanent stacked bars!
 */
export function OverlayToolbar({
  tool,
  onSelectTool,
  optionsBar,
  dropdown,
  dropdownOpen = false
}: OverlayToolbarProps) {
  const store = useCanvasEditorStore()

  useEffect(() => {
    store.getState().enterTool(tool, 0)
  }, [store, tool])

  useEffect(() => {
    return store.getState().subscribeEffects((eff) => {
      if (eff.type === 'tool_cancelled') {
        onSelectTool('select')
      }
    })
  }, [store, onSelectTool])

  return (
    <CanvasToolbar
      toolbarId="map-template-tools"
      tools={MAP_TEMPLATE_TOOLS}
      onSelectTool={(id) => onSelectTool(id as MapTool)}
      optionsBar={optionsBar}
      dropdown={dropdown}
      dropdownOpen={dropdownOpen}
    />
  )
}
