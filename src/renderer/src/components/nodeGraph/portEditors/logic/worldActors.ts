import type { WorldActor } from '@shared/whereabouts'
import { engine } from '../../../../lib/ipc'
import { useLive } from '../../../../lib/useLive'
import type { BrowseOption } from '../../../ui'

/** Every World's NPCs, placed characters and things with pieces on its maps, as the Entity pickers list them; none are fetched while `needed` is false. */
export const useWorldActors = (needed = true): WorldActor[] =>
  useLive(() => (needed ? engine('worlds.actors', {}) : Promise.resolve([])), ['worlds.changed', 'npcs.changed'], [needed]) ?? []

export const actorOptions = (actors: readonly WorldActor[]): BrowseOption[] =>
  actors.map((a) => ({ value: a.id, label: a.name, group: a.mapName ? `${a.worldName} · ${a.mapName}` : a.worldName, note: a.what }))
