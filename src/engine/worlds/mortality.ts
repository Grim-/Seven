import { Health, resolveMortality } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { npcActorId, splitNpcRef, type SaveNpcState } from '@shared/worldNpcs'
import { effectCatalog } from '../effects/catalog'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'

const SPAWNED_RECORD = 'spawners'

function spawnerActorSet(save: GameSave): Set<string> {
  const out = new Set<string>()
  const group = save.records[SPAWNED_RECORD] ?? {}
  for (const rec of Object.values(group)) {
    if (rec && typeof rec.creature === 'string' && rec.creature) {
      out.add(rec.creature)
      const split = splitNpcRef(rec.creature)
      if (split) out.add(split.id)
    }
  }
  return out
}

function isActorDead(state: SaveNpcState, catalog: Catalog | null): boolean {
  if (state.dead === true) return true
  if (state.game && catalog) {
    const hp = GameEntity.fromRecord(state.game, catalog).comp(Health)
    if (hp && (hp.isDead || hp.get() <= 0)) return true
  }
  if (state.dnd && state.dnd.hp.max > 0 && state.dnd.hp.cur <= 0) return true
  return false
}

function removeActorFromSave(save: GameSave, npcId: string): GameSave {
  const actorId = npcActorId(save.world, npcId)
  const { [npcId]: _gone, ...restNpcs } = save.npcs
  const nextStand = Object.fromEntries(
    Object.entries(save.stand).map(([mapId, entries]) => [
      mapId,
      Object.fromEntries(Object.entries(entries).filter(([k]) => k !== actorId && k !== npcId))
    ])
  )
  return {
    ...save,
    npcs: restNpcs,
    stand: nextStand
  }
}

export interface SweepMortalityOptions {
  /** If supplied, actors standing on any map OTHER than `activeMapId` are treated as left behind (triggers `clearOnMapLeave`). */
  activeMapId?: string | null
  /** Explicit map being exited (triggers `clearOnMapLeave` for corpses on that map). */
  leavingMapId?: string | null
  catalog?: Catalog | null
}

/**
 * Evaluates every dead NPC/creature in a save against its pure ECS `Mortality` component:
 * - Stamps `diedAt` on any newly dead actor so decay timing is deterministic against `save.clock.time`.
 * - Clears `'vanish'` actors immediately (outside active combat).
 * - Clears `'decay'` actors once `decayMinutes` have elapsed OR when leaving their map (`clearOnMapLeave`).
 * - Always preserves `'persist'` actors (such as named story NPCs).
 */
export function sweepDeadNpcs(
  save: GameSave,
  opts: SweepMortalityOptions = {}
): { save: GameSave; removed: string[]; changed: boolean } {
  // Never remove corpses while a battle is actively running
  if (save.battle && save.battle.status === 'active') {
    return { save, removed: [], changed: false }
  }

  const catalog = opts.catalog ?? effectCatalog()
  const spawned = spawnerActorSet(save)
  const partySet = new Set(save.party ?? [])
  const now = save.clock.time
  const removed: string[] = []
  let nextSave = save
  let changed = false

  for (const [npcId, state] of Object.entries(save.npcs)) {
    if (!state) continue
    const actorId = npcActorId(save.world, npcId)
    if (partySet.has(actorId) || partySet.has(npcId)) continue

    const baseTemplate = npcs.find(npcId, save.world, 'template')
    const mergedRecord = state.game ?? baseTemplate?.game ?? null
    const dead = isActorDead(
      {
        ...state,
        game: mergedRecord,
        dnd: state.dnd !== undefined ? state.dnd : baseTemplate?.dnd
      },
      catalog
    )
    if (!dead) continue

    const isSpawnedCreature =
      spawned.has(npcId) ||
      spawned.has(actorId) ||
      Boolean(!baseTemplate && state.sourceTemplateId)

    const mortality = resolveMortality(mergedRecord, catalog, { isSpawnedCreature })

    // Stamp `diedAt` once so decay duration counts cleanly from death
    let diedAt = state.diedAt
    if (diedAt === undefined) {
      diedAt = now
      nextSave = {
        ...nextSave,
        npcs: {
          ...nextSave.npcs,
          [npcId]: { ...state, dead: true, diedAt }
        }
      }
      changed = true
    }

    if (mortality.onDeath === 'persist') continue

    if (mortality.onDeath === 'vanish') {
      nextSave = removeActorFromSave(nextSave, npcId)
      removed.push(actorId)
      changed = true
      continue
    }

    // onDeath === 'decay'
    const elapsedSeconds = Math.max(0, now - diedAt)
    const decayExpired = mortality.decayMinutes <= 0 || elapsedSeconds >= mortality.decayMinutes * 60
    const stoodOnMap = Object.entries(nextSave.stand).find(
      ([, entries]) => actorId in entries || npcId in entries
    )?.[0] ?? null

    const leftMap =
      mortality.clearOnMapLeave &&
      Boolean(
        (opts.leavingMapId && stoodOnMap === opts.leavingMapId) ||
        (opts.activeMapId && stoodOnMap && stoodOnMap !== opts.activeMapId)
      )

    if (decayExpired || leftMap) {
      nextSave = removeActorFromSave(nextSave, npcId)
      removed.push(actorId)
      changed = true
    }
  }

  return { save: nextSave, removed, changed }
}

/**
 * Runs a mortality sweep on the active save for `worldId`, persisting changes and notifying listeners.
 */
export function sweepWorldDeadNpcs(
  worldId: string,
  opts: SweepMortalityOptions = {}
): { removed: string[]; changed: boolean } {
  const save = saveInPlay(worldId, true)
  if (!save) return { removed: [], changed: false }
  const res = sweepDeadNpcs(save, opts)
  if (!res.changed) return { removed: [], changed: false }
  saves.write(res.save)
  if (res.removed.length > 0) npcs.emit('changed', worldId)
  return { removed: res.removed, changed: true }
}
