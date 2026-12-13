import type { Component } from '@shared/game/core'
import { heldVerbs } from '../../verbs'
import { readyAction, type ReadyTargetAction } from './registry'

export function bodyTargetActions(comps: Component[], name: string, body: string): ReadyTargetAction[] {
  return heldVerbs(comps, { name, body }).map(({ verb, label, icon, run }) => ({
    ...readyAction(verb.key ?? verb.id, verb.rank, icon, label, () => void run()),
    interaction: verb
  }))
}
