import { BAKE_BATCH_DEFAULT, BAKE_BATCH_MAX, BAKE_BATCH_MIN } from '@shared/mapBake/batch'
import { useApp } from '../../store/app'
import { failed } from '../../lib/notify'
import { ScrubNumber, SettingCard, SettingRow } from '../../components/ui'
import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'
import { FillChunkLimit } from '../../components/maps/tools/paintModes/FillChunkLimit'

/** How much of a map work holds at once: a fill's reach, and a bake's batch. */
export function MapsWork() {
  const batch = useApp((s) => s.settings?.bakeChunkBatch) ?? BAKE_BATCH_DEFAULT
  const updateSettings = useApp((s) => s.updateSettings)
  return (
    <SettingCard title="Maps">
      <SettingRow label="Fill reach" hint={`The most chunks (${COLLISION_CHUNK} × ${COLLISION_CHUNK} tiles) one fill loads before it stops and asks to go on.`}>
        <FillChunkLimit />
      </SettingRow>
      <SettingRow label="Bake batch" hint="How many chunks a bake (cells, generator) makes, saves and lets go at a time. Larger is faster and holds more.">
        <ScrubNumber
          className="w-24"
          label="Batch"
          unit="ch"
          value={batch}
          min={BAKE_BATCH_MIN}
          max={BAKE_BATCH_MAX}
          step={1}
          defaultValue={BAKE_BATCH_DEFAULT}
          title={`How many chunks (${COLLISION_CHUNK} × ${COLLISION_CHUNK} tiles) a bake makes, saves and lets go at a time`}
          onChange={(bakeChunkBatch) => void updateSettings({ bakeChunkBatch }).catch(failed('Could not save the bake batch'))}
        />
      </SettingRow>
    </SettingCard>
  )
}
