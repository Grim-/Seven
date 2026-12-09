import { presenceTypes } from '../../beings/presence'
import { registerConditionKind } from '../conditionKinds'

registerConditionKind({
  kind: 'presence',
  label: 'Presence',
  description: 'Where the thing is held in the world (on a map, on the roster, nowhere…).',
  sentence: () => {
    const types = presenceTypes()
    return [
      'is',
      {
        key: 'presence',
        spec: { kind: 'choice', choices: types.map((t) => t.type), labels: Object.fromEntries(types.map((t) => [t.type, t.label])), default: 'map', description: 'Presence type.' }
      }
    ]
  },
  make: () => ({ type: 'presence', presence: 'map' }),
  explain: (d) => `Presence ${String(d.presence || '?')}`,
  check: (def, ctx) => Boolean(def.presence) && ctx.scope?.presence === def.presence
})
