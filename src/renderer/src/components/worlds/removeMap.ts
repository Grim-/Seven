import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { forgetUnsaved } from '../../store/unsaved'
import { confirmDelete } from '../ui'

/** Asks before removing a map from a world, naming what leads to it and will then lead nowhere. */
export function askRemoveWorldMap(world: string, map: string, name: string): void {
  void engine('worlds.leadingTo', { id: world, map })
    .then((leading) => {
      const named = leading.map((l) => `${l.name} (${l.mapName})`).join(', ')
      confirmDelete(
        `Remove ${name} from this world?`,
        `Removes this world's copy and everything changed on it. The map in Map Studio stays.${named ? ` These will lead nowhere: ${named}.` : ''}`,
        () => {
          forgetUnsaved('world_map', `${world}/${map}`)
          return engine('worlds.dropMap', { id: world, map })
        },
        undefined,
        'Remove from World'
      )
    })
    .catch(failed('Could not read what leads to the map'))
}
