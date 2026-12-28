import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'
import { FILL_CHUNKS_DEFAULT, FILL_CHUNKS_MAX, FILL_CHUNKS_MIN } from '@shared/mapLayers/tileFlood'
import { useApp } from '../../../../store/app'
import { failed } from '../../../../lib/notify'
import { ScrubNumber } from '../../../ui'
import { fillChunkLimit } from './fillHolding'

/** The most chunks one Fill may load before it stops and asks to go on (the `fillChunkLimit` setting). */
export function FillChunkLimit() {
  const value = useApp((s) => s.settings?.fillChunkLimit) ?? fillChunkLimit()
  const updateSettings = useApp((s) => s.updateSettings)
  return (
    <ScrubNumber
      className="w-24"
      label="Reach"
      unit="ch"
      value={value}
      min={FILL_CHUNKS_MIN}
      max={FILL_CHUNKS_MAX}
      step={1}
      defaultValue={FILL_CHUNKS_DEFAULT}
      title={`The most chunks (${COLLISION_CHUNK} × ${COLLISION_CHUNK} tiles) one fill loads before it stops and asks to go on`}
      onChange={(fillChunkLimit) => void updateSettings({ fillChunkLimit }).catch(failed('Could not save the fill reach'))}
    />
  )
}
