import { layerHas } from '../../core'
import { componentTypeSpec, registerConditionKind } from '../conditionKinds'

registerConditionKind({
  kind: 'regionHas',
  label: 'Region Has',
  description: 'The current Region has a component of this type.',
  sentence: () => ['in a region with', { key: 'component', spec: componentTypeSpec('Component type on the Region.') }],
  make: () => ({ type: 'regionHas', component: '' }),
  explain: (d) => `In a region with ${String(d.component || '?')}`,
  check: (def, ctx) => layerHas(ctx.scope?.region, String(def.component ?? '').trim())
})
