import { saveInPlay } from './playLayer'
import { worldEvents } from './events'
import { wakeMapSpawners } from './spawners'
import { worlds } from './store'
import { syncAlmanacs } from './time'
import { noteFailure } from '../util/report'

export interface SimulationStepResult {
  activatedEvents: string[]
}

/**
 * Single reactive simulation cascade for a world save.
 * Every flag mutation, rest, clock advance, battle outcome, or event resolution
 * calls this so dormant World Events, Almanac clocks, and map spawners stay in sync.
 */
export function evaluateWorldSimulation(
  worldId: string,
  reason: string,
  opts: { mapId?: string; skipSpawners?: boolean } = {}
): SimulationStepResult {
  const activatedEvents: string[] = []
  if (!worldId) return { activatedEvents }

  const save = saveInPlay(worldId, true)
  if (!save) return { activatedEvents }

  try {
    syncAlmanacs(save)
  } catch (err) {
    noteFailure(err, 'almanac', `Could not sync Almanac during simulation (${reason})`)
  }

  try {
    const triggered = worldEvents.checkTriggers(worldId)
    if (Array.isArray(triggered) && triggered.length) activatedEvents.push(...triggered)
  } catch (err) {
    noteFailure(err, 'worlds', `Could not evaluate world event triggers (${reason})`)
  }

  if (!opts.skipSpawners && !save.battle) {
    const uses = opts.mapId ? worlds.outlineUses(worldId).filter((u) => u.map === opts.mapId) : worlds.outlineUses(worldId)
    for (const u of uses) {
      try {
        wakeMapSpawners(worldId, u.map, false)
      } catch (err) {
        noteFailure(err, 'worlds', `Could not wake spawners on ${u.map} during simulation (${reason})`)
      }
    }
  }

  return { activatedEvents }
}
