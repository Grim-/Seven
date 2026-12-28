import { Maximize2, Minus, Plus } from 'lucide-react'
import { CameraButtons } from './CameraButtons'

export function ZoomControls({ onIn, onOut, onFit }: { onIn: () => void; onOut: () => void; onFit: () => void }) {
  return (
    <CameraButtons
      className="absolute bottom-2.5 right-2.5 z-10"
      items={[
        { label: 'Zoom in', icon: <Plus />, onSelect: onIn },
        { label: 'Zoom out', icon: <Minus />, onSelect: onOut },
        { label: 'Fit', icon: <Maximize2 />, onSelect: onFit }
      ]}
    />
  )
}
