import type { WorldActor } from '@shared/whereabouts'
import { engine } from '../../../../lib/ipc'
import { useLive } from '../../../../lib/useLive'
import type { BrowseOption } from '../../../ui'

/** Every World's NPCs and placed characters, as the Entity pickers list them. */
export const useWorldActors = (): WorldActor[] => useLive(() => engine('worlds.actors', {}), ['worlds.changed', 'npcs.changed']) ?? []

export const actorOptions = (actors: readonly WorldActor[]): BrowseOption[] =>
  actors.map((a) => ({ value: a.id, label: a.name, group: a.worldName, note: a.source === 'npc' ? 'NPC' : 'Character' }))
