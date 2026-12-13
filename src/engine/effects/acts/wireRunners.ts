import { placedKey } from '@shared/effects'
import { actText } from '@shared/game/wireActs'
import { signalPlaced } from '../run'
import { registerWireRunner } from '../wires'
import { applyFlag } from './flag'

registerWireRunner('signal', ({ actorSheet, outcome, world, at, act, incoming, path }) => {
  const signal = actText(act.signal) || incoming
  const next = signalPlaced(world, at, signal, { actorSheet, linkPath: path, source: null, target: null })
  outcome.results.push(...next.results)
  outcome.view.push(...next.view)
  return next.lines
})

registerWireRunner('flag', ({ world, at, act }) => {
  applyFlag(world, 'own', placedKey(at), act.flag, act.value)
  return []
})

registerWireRunner('verb', ({ actorSheet, outcome, at, act, path }) => {
  outcome.view.push({ kind: 'do_verb', data: { ...at, actorSheet, verb: actText(act.verb), path } })
  return []
})

registerWireRunner('body', ({ actorSheet, outcome, at, act, path }) => {
  outcome.view.push({ kind: 'wire_body', data: { ...at, actorSheet, binding: act.body, path } })
  return []
})
