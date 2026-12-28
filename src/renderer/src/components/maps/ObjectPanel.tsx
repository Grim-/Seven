import type { ReactNode } from 'react'
import { objectCenter, type MapLayer, type ObjectLayerData } from '@shared/maps'
import { PlacedObjectInspector } from './PlacedObjectInspector'

interface Props {
  object: ObjectLayerData
  layers?: MapLayer[]
  world?: string
  entrances?: ReactNode
  isExpanded?: boolean
  onToggleExpand?: () => void
  onChange: (next: ObjectLayerData) => void
  onClose?: () => void
  onDuplicate?: () => void
  onDelete: () => void
  onBringToFront?: () => void
  onSendToBack?: () => void
}

export function ObjectPanel({
  object,
  layers,
  world = '',
  entrances,
  onChange,
  onDuplicate,
  onDelete,
  onBringToFront,
  onSendToBack
}: Props) {
  return (
    <PlacedObjectInspector
      object={object}
      origin={objectCenter(object, layers)}
      world={world}
      entrances={entrances}
      onChange={onChange}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
      onBringToFront={onBringToFront}
      onSendToBack={onSendToBack}
    />
  )
}
