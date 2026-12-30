import type { ReactNode } from 'react'
import { objectCenter, type MapLayer, type ObjectLayerData } from '@shared/maps'
import type { ThingLinksProps } from '../worlds/mapLayers/ThingWiring'
import { PlacedObjectInspector } from './PlacedObjectInspector'

interface Props {
  object: ObjectLayerData
  layers?: MapLayer[]
  world?: string
  entrances?: ReactNode
  links?: ThingLinksProps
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
  links,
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
      links={links}
      onChange={onChange}
      onDuplicate={onDuplicate}
      onDelete={onDelete}
      onBringToFront={onBringToFront}
      onSendToBack={onSendToBack}
    />
  )
}
