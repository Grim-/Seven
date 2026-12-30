import { FACTION_STANCES, type FactionStance } from '@shared/game/factions'
import type { EffectOutcome } from '@shared/effects'
import { ChangeMap } from '@shared/game/components/world/ChangeMap'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { createComponent } from '@shared/game/core'
import type { Crossed, Held } from '@shared/game/crossing'
import { mapStateKey } from '@shared/game/interior'
import { partyMembers } from '@shared/game/save'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'
import { almanacs } from '../../almanac/store'
import { factions } from '../../factions/store'
import { crossTo } from '../../worlds/crossing'
import { saves } from '../../worlds/saves'
import { saveInPlay } from '../../worlds/playLayer'
import { wakeMapSpawners } from '../../worlds/spawners'
import { WorldError, worlds } from '../../worlds/store'
import { registerWorldAct } from '../acts'

function splitPair(raw: unknown): { mapId: string; id: string } {
  const s = String(raw ?? '').trim()
  const at = s.indexOf(':')
  if (at > 0) return { mapId: s.slice(0, at), id: s.slice(at + 1) }
  return { mapId: '', id: s }
}

function cleanPlaceKey(raw: unknown): string {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  return s.includes('/') ? (s.split('/').pop() ?? s) : s
}

/** Adds what heard of a crossing did or has to show to the effect that set it off. */
function took(outcome: EffectOutcome, went: Crossed | Held): void {
  if (went.state !== 'crossed') return
  outcome.results.push(...went.outcome.results)
  outcome.lines.push(...went.outcome.lines)
  outcome.view.push(...went.outcome.view)
}

registerWorldAct('move_character', (data, { world, outcome }) => {
  const rawChar = String(data.character ?? '').trim()
  const placeKey = cleanPlaceKey(data.place)
  if (!world || !rawChar || !placeKey || !saveInPlay(world, true)) return null
  took(outcome, crossTo(world, { who: [rawChar], to: { type: 'place', place: placeKey }, by: 'Move' }))
  return null
})

registerWorldAct('change_map', (data, { world, target, targetKey, actor, outcome, catalog }) => {
  const piece = createComponent({ ...data, type: ChangeMap.type })
  // Whoever it acts on goes; on a placed thing, whoever used it.
  const who = targetKey?.startsWith('sheet:') ? targetKey.slice('sheet:'.length) : actor
  if (!world || !who || !(piece instanceof ChangeMap)) return null
  // Left for them to choose: Play shows the way there, and going asks again.
  if (piece.asks) {
    outcome.view.push({ kind: 'change_map', data, target: who })
    return null
  }
  const to = piece.destination()
  const save = saveInPlay(world, true)
  if (!to || !save) return null
  const clock = catalog.time(save.clockId) ?? catalog.times()[0] ?? null
  took(outcome, crossTo(world, { who: [who], to, by: target.name, seconds: piece.seconds || (clock?.defaultExitSeconds ?? 0) }, { show: true }))
  return null
})

registerWorldAct('passage', (data, { world, target, targetKey, actor, outcome, catalog }) => {
  const piece = createComponent({ ...data, type: PassagePiece.type })
  const who = targetKey?.startsWith('sheet:') ? targetKey.slice('sheet:'.length) : actor
  if (!world || !who || !(piece instanceof PassagePiece)) return null
  const save = saveInPlay(world, true)
  if (!save) return null
  const sealed = piece.sealedFor(save.flags)
  if (sealed) throw new WorldError(sealed)
  const currentMap = Object.keys(save.stand).find((m) => who in (save.stand[m] ?? {})) ?? ''
  if (piece.asks) {
    outcome.view.push({ kind: 'passage', data: { ...data, currentMap }, target: who })
    return null
  }
  const to = piece.destination({ use: (map) => worlds.outlineUse(world, map) }, currentMap)
  if (!to) return null
  const party = partyMembers(save)
  const travelers = party.includes(who) ? party : [who]
  const clock = catalog.time(save.clockId) ?? catalog.times()[0] ?? null
  const seconds = piece.mode === 'layer' ? piece.seconds : (piece.seconds || (clock?.defaultExitSeconds ?? 0))
  took(outcome, crossTo(world, { who: travelers, to, by: piece.actionLabel || target.name, seconds }, { show: true }))
  return null
})

registerWorldAct('set_map_layer', (data, { world }) => {
  const { mapId, id: layerId } = splitPair(data.layer)
  const mode = String(data.mode ?? 'open')
  const save = world ? saveInPlay(world, true) : null
  if (!world || !save) return null
  if (!layerId || !mapId) throw new WorldError('Pick the layer and its map.')
  const targetMap = mapStateKey(save, mapId)

  const prevMap = save.mapLayers?.[targetMap] ?? {}
  const prevLayer = prevMap[layerId] ?? {}
  const { collision: _own, ...uncovered } = prevLayer
  const next =
    mode === 'show'
      ? { ...prevLayer, visible: true }
      : mode === 'hide'
        ? { ...prevLayer, visible: false }
        : mode === 'open'
          ? { ...prevLayer, collision: '' }
          : mode === 'block'
            ? uncovered
            : null
  if (!next) throw new WorldError(`Unknown layer change "${mode}".`)

  saves.write({
    ...save,
    mapLayers: {
      ...(save.mapLayers ?? {}),
      [targetMap]: {
        ...prevMap,
        [layerId]: next
      }
    }
  })
  return null
})

registerWorldAct('control_spawner', (data, { world }) => {
  const { mapId, id: spawnerId } = splitPair(data.spawner)
  const mode = String(data.mode ?? 'activate')
  const save = world ? saveInPlay(world, true) : null
  if (!world || !save) return null

  // Spawn records are kept per spawner, so a reset needs no map; with no spawner it resets them all.
  if (mode === 'reset' && !mapId) {
    const records = spawnerId ? Object.fromEntries(Object.entries(save.records.spawners ?? {}).filter(([k]) => k !== spawnerId)) : {}
    saves.write({ ...save, records: { ...save.records, spawners: records } })
    return null
  }
  if (!spawnerId || !mapId) throw new WorldError(`Pick the spawner and its map to ${mode === 'spawnNow' ? 'spawn now' : mode}.`)
  const instance = worlds.outlineUse(world, mapId)?.instance
  if (!instance || !thingsInSpaces(instance, 'spawners').some((s) => s.id === spawnerId)) throw new WorldError(`There is no spawner "${spawnerId}" on ${instance?.name ?? `map "${mapId}"`}.`)
  const targetMap = mapStateKey(save, mapId)

  const prevMapStates = save.spawnerStates?.[targetMap] ?? {}
  const nextSpawnerStates = {
    ...(save.spawnerStates ?? {}),
    [targetMap]: {
      ...prevMapStates,
      [spawnerId]: { disabled: mode === 'disable' }
    }
  }

  const prevRecords = { ...(save.records.spawners ?? {}) }
  if (mode === 'reset' || mode === 'activate' || mode === 'spawnNow') {
    delete prevRecords[spawnerId]
  }

  saves.write({
    ...save,
    spawnerStates: nextSpawnerStates,
    records: { ...save.records, spawners: prevRecords }
  })

  if (mode === 'activate' || mode === 'spawnNow') {
    wakeMapSpawners(world, mapId, true)
  }
  return null
})

registerWorldAct('update_faction', (data, { world }) => {
  const factionId = String(data.faction ?? '').trim()
  const change = String(data.change ?? 'adjustPower')
  const rawVal = String(data.value ?? '').trim()
  if (!world || !factionId) return null

  const current = factions.get(factionId, world, 'play')
  if (change === 'adjustPower') {
    const delta = Number(rawVal) || 0
    factions.updateInSave(world, current.id, { power: (current.power ?? 0) + delta })
  } else if (change === 'setPower') {
    const next = Number(rawVal)
    if (Number.isFinite(next)) factions.updateInSave(world, current.id, { power: next })
  } else if (change === 'setStance') {
    if ((FACTION_STANCES as readonly string[]).includes(rawVal)) {
      factions.updateInSave(world, current.id, { defaultStance: rawVal as FactionStance })
    }
  } else if (change === 'setLeader') {
    factions.updateInSave(world, current.id, { leaderSheet: rawVal || null })
  }
  return null
})

registerWorldAct('log_almanac', (data, { world }) => {
  const title = String(data.title ?? '').trim()
  const summary = String(data.summary ?? '').trim()
  const save = world ? saveInPlay(world, true) : null
  if (!save?.almanacId || (!title && !summary)) return null
  almanacs.recordEntry(save.almanacId, {
    kind: 'milestone',
    title: title || summary,
    summary: summary || title
  })
  return null
})
