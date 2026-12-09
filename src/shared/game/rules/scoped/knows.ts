import { registerConditionKind } from '../conditionKinds'

registerConditionKind({
  kind: 'knows',
  label: 'Knows',
  description: "The character's knowledge (their sheet's known entries) includes this link.",
  sentence: () => ['knows', { key: 'ref', spec: { kind: 'text', default: '', description: 'A link such as @sheet:id or @lore:id.' } }],
  make: () => ({ type: 'knows', ref: '' }),
  explain: (d) => `Knows ${String(d.ref || '?')}`,
  check: (def, ctx) => {
    const ref = String(def.ref ?? '').trim()
    return Boolean(ref) && Boolean(ctx.scope?.knows?.includes(ref))
  }
})
