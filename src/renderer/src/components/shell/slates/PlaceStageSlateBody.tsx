import { Layers } from 'lucide-react'
import { PLACE_TYPE_KEY, type WorldEntity } from '@shared/world'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { PlaceStageEditor } from '../../worlds/PlaceStageEditor'
import { EmptyState } from '../../ui'
import { registerSlateBody, type SlateBodyProps } from './registry'

function PlaceStageSlateBody({ slate }: SlateBodyProps) {
  const worldId = typeof slate.body.worldId === 'string' ? slate.body.worldId : ''
  const placeKey = typeof slate.body.placeKey === 'string' ? slate.body.placeKey : ''

  const places =
    useLive<Record<string, WorldEntity>>(
      () =>
        worldId
          ? engine('worlds.records', { id: worldId, type: PLACE_TYPE_KEY }).catch(
              noteFailure('worlds', 'Could not load place stage', () => ({}))
            )
          : Promise.resolve({}),
      'worlds.changed',
      [worldId]
    ) ?? {}

  const place = placeKey ? places[placeKey] : undefined
  if (!worldId || !placeKey || !place) {
    return <EmptyState title="Place not found">This Place is no longer in its World.</EmptyState>
  }

  const placeName = String(place.Name || placeKey)

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden p-1">
      <PlaceStageEditor
        worldId={worldId}
        placeKey={placeKey}
        placeName={placeName}
        place={place}
        floating
        defaultPreview={typeof slate.body.preview === 'boolean' ? slate.body.preview : undefined}
        onSaveStage={(serialized) => {
          void engine('worlds.put', {
            id: worldId,
            type: PLACE_TYPE_KEY,
            key: placeKey,
            entity: { Stage: serialized }
          }).catch(failed('Could not save Place Stage'))
        }}
      />
    </div>
  )
}

registerSlateBody('place-stage', {
  tag: 'STAGE',
  icon: <Layers className="h-3.5 w-3.5" />,
  Body: PlaceStageSlateBody
})
