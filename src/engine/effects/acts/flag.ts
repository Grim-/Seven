import type { Flags } from '@shared/maps'
import type { GameSave } from '@shared/game/save'
import { saveInPlay } from '../../worlds/playLayer'
import { saves } from '../../worlds/saves'
import { evaluateWorldSimulation } from '../../worlds/simulation'
import { registerWorldAct } from '../acts'

const parse = (raw: string): string | number | boolean => (raw === 'true' ? true : raw === 'false' ? false : Number.isFinite(Number(raw)) ? Number(raw) : raw)

function withFlag(flags: Flags, flag: string, raw: string): Flags {
  const next = { ...flags }
  if (raw) next[flag] = parse(raw)
  else delete next[flag]
  return next
}

function flagged(save: GameSave, scope: unknown, targetKey: string | null, flag: string, raw: string): GameSave | null {
  if (scope !== 'own') return { ...save, flags: withFlag(save.flags, flag, raw) }
  if (!targetKey) return null
  return { ...save, thingFlags: { ...save.thingFlags, [targetKey]: withFlag(save.thingFlags[targetKey] ?? {}, flag, raw) } }
}

export function applyFlag(world: string | null, scope: unknown, targetKey: string | null, rawFlag: unknown, rawValue: unknown): boolean {
  const flag = String(rawFlag ?? '').trim()
  const save = world ? saveInPlay(world, true) : null
  const next = flag && save ? flagged(save, scope, targetKey, flag, String(rawValue ?? '')) : null
  if (!next || !world) return false
  saves.write(next)
  evaluateWorldSimulation(world, `flag:${flag}`)
  return true
}

registerWorldAct('set_flag', (data, { world, targetKey }) => {
  applyFlag(world, data.scope, targetKey, data.flag, data.value)
  return null
})
