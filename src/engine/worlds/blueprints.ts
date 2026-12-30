import type { GameSave } from '@shared/game/save'
import type { MapSpot, WorldSpot } from '@shared/maps'
import { splitNpcRef } from '@shared/worldNpcs'
import { blueprintCreature, blueprintSourceOf } from './bestiaries'
import { npcs } from './npcs'
import { stampNpcs } from './npcStamp'
import { WorldError } from './store'

const NPC_SOURCE = 'world-npc'
const namesNpc = (id: string): boolean => splitNpcRef(id) !== null || /^@?npc:/i.test(id)

function spawnActor(world: string, map: string, source: string, id: string, name: string, faction: string, at: MapSpot): { save: GameSave; actorId: string } {
  if (source === NPC_SOURCE || !source.trim() || namesNpc(id)) {
    const { save, actorIds } = stampNpcs({ world, target: id, source: source || null, name: name || null, faction: faction || null, map, at })
    return { save, actorId: actorIds[0] }
  }
  return npcs.spawnEntityInSave(world, map, blueprintCreature(source, id, name), faction, at)
}

export const spawnBlueprint = (world: string, map: string, source: string, id: string, name: string, faction: string, at: MapSpot): GameSave =>
  spawnActor(world, map, source, id, name, faction, at).save

/** Puts a creature of any bestiary, or a copy of a World NPC, on a map of the save in play, and says who it is there. */
export function summon(world: string, creature: string, faction: string, { map, layer, at }: WorldSpot): string {
  if (!creature) throw new WorldError('Pick the creature.')
  const source = namesNpc(creature) ? NPC_SOURCE : blueprintSourceOf(creature)
  if (!source) throw new WorldError(`There is no creature "${creature}".`)
  return spawnActor(world, map, source, creature, '', faction, { layer, at }).actorId
}
