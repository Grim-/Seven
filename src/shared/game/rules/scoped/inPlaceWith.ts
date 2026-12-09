import { layerHas } from '../../core'
import { componentTypeSpec, registerConditionKind } from '../conditionKinds'

registerConditionKind({
  kind: 'inPlaceWith',
  label: 'In Place With',
  description: 'The current Place has a component of this type.',
  sentence: () => ['in a place with', { key: 'component', spec: componentTypeSpec('Component type on the Place.') }],
  make: () => ({ type: 'inPlaceWith', component: '' }),
  explain: (d) => `In a place with ${String(d.component || '?')}`,
  check: (def, ctx) => layerHas(ctx.scope?.place, String(def.component ?? '').trim())
})
