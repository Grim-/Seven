import type { Component } from '@shared/game/core'
import { heldVerbs } from '../../verbs'
import type { ReadyTargetAction } from './registry'

export function bodyTargetActions(comps: Component[], name: string, body: string): ReadyTargetAction[] {
  return heldVerbs(comps, { name, body }).map(({ verb, label, icon, run }) => ({
    action: {
      id: verb.key ?? verb.id,
      rank: verb.rank,
      icon,
      tone: 'quiet',
      menu: true,
      label: () => label,
      short: () => label,
      offered: () => true,
      run: () => void run()
    },
    label,
    short: label,
    run: () => void run()
  }))
}
