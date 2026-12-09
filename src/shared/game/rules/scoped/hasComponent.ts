import { componentTypeSpec, registerConditionKind } from '../conditionKinds'

registerConditionKind({
  kind: 'hasComponent',
  label: 'Has Component',
  description: 'The entity itself has a component of this type.',
  sentence: () => ['has', { key: 'component', spec: componentTypeSpec('Component type.') }],
  make: () => ({ type: 'hasComponent', component: '' }),
  explain: (d) => `Has ${String(d.component || '?')}`,
  check: (def, ctx) => {
    const type = String(def.component ?? '').trim()
    return Boolean(type) && ctx.self.comps.some((c) => c.type === type)
  }
})
