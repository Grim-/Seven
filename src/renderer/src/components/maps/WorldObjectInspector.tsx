import type { ReactNode } from 'react'
import type { ConditionGating, ObjectLayerData } from '@shared/maps'
import type { Point } from '@shared/shapes'
import type { ThingLinksProps } from '../worlds/mapLayers/ThingWiring'
import { PlacedObjectInspector } from './PlacedObjectInspector'

interface Props {
  object: ObjectLayerData
  origin?: Point
  placeBound?: boolean
  boundPlace?: { key: string; name: string; onOpen: () => void }
  onMakePlace?: () => void
  world?: string
  gating?: ConditionGating
  links?: ThingLinksProps
  entrances?: ReactNode
  onChange: (next: ObjectLayerData) => void
  onChangeGating: (gating: ConditionGating | null) => void
  onDuplicate?: () => void
  onBringToFront?: () => void
  onSendToBack?: () => void
  onDelete: () => void
  onClose?: () => void
}

export function WorldObjectInspector({
  object,
  origin,
  placeBound,
  boundPlace,
  onMakePlace,
  world = '',
  gating,
  links,
  entrances,
  onChange,
  onChangeGating,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  onDelete
}: Props) {
  return (
    <PlacedObjectInspector
      object={object}
      origin={origin}
      world={world}
      placeBound={placeBound}
      boundPlace={boundPlace}
      onMakePlace={onMakePlace}
      gating={gating}
      onChangeGating={onChangeGating}
      links={links}
      entrances={entrances}
      onChange={onChange}
      onDuplicate={onDuplicate}
      onBringToFront={onBringToFront}
      onSendToBack={onSendToBack}
      onDelete={onDelete}
    />
  )
}
