import { newCreatureSpawner } from '@shared/maps'
import { SpawnerPinFace } from '../SpawnerLayer'

const AT_POINTER = { x: 0, y: 0 }

/** A spawner held by a placing tool: drawn as the spawner it will place, centred on the pointer. */
export function HeldSpawner({ monster }: { monster: { id: string; name: string } }) {
  return (
    <div className="flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
      <SpawnerPinFace spawner={newCreatureSpawner(monster, AT_POINTER)} />
    </div>
  )
}
