import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import './support/viteGlob'

await import('../src/shared/game/components')
await import('../src/shared/game/rules/conditions')
const { componentTypes, conditionFields, conditionTypes } = await import('../src/shared/game/core')
const { defType } = await import('../src/shared/game/defs')

type Spec = { templateKind?: string; of?: Spec }
const kindsIn = (spec: Spec): string[] => [...(spec.templateKind ? [spec.templateKind] : []), ...(spec.of ? kindsIn(spec.of) : [])]

describe('template kinds', () => {
  it('every piece param names a real definition type', () => {
    const wrong = componentTypes().flatMap((Class) =>
      Object.entries(Class.PARAMS as Record<string, Spec>).flatMap(([key, spec]) => kindsIn(spec).filter((k) => !defType(k)).map((k) => `${Class.type}.${key}: ${k}`))
    )
    assert.deepEqual(wrong, [])
  })

  it('every condition field names a real definition type', () => {
    const wrong = conditionTypes().flatMap((type) =>
      Object.entries(conditionFields(type) as Record<string, Spec>).flatMap(([key, spec]) => kindsIn(spec).filter((k) => !defType(k)).map((k) => `${type}.${key}: ${k}`))
    )
    assert.deepEqual(wrong, [])
  })
})

const { componentClass, paramRefs } = await import('../src/shared/game/core')
const { misfitsOf } = await import('../src/shared/game/defs/misfits')

const refsOf = (type: string, params: Record<string, unknown>) => {
  const out: string[] = []
  const push = (kind: string | undefined, id: unknown) => {
    if (kind && typeof id === 'string' && id) out.push(`${kind}/${id}`)
  }
  const none = () => undefined
  for (const [key, spec] of Object.entries(componentClass(type)?.PARAMS ?? {})) paramRefs(spec as never, params[key], { template: push, entry: push, components: none, conditions: none, board: none })
  return out
}

describe('declared refs', () => {
  it('template roots name their own definition', () => {
    assert.deepEqual(refsOf('item', { id: 'sword' }), ['game_item/sword'])
    assert.deepEqual(refsOf('buff', { id: 'burn' }), ['game_buff/burn'])
    assert.deepEqual(refsOf('trait', { id: 'brave', sourceClass: 'mage' }), ['game_trait/brave', 'game_class/mage'])
  })

  it('VFX emitters and visual effects name their library entries', () => {
    assert.deepEqual(refsOf('vfx.emitter', { vfxPrefabId: 'flame', impactVfxId: 'spark' }), ['vfx/flame', 'vfx/spark'])
    const effects = Object.entries(componentClass('zone.atmosphere')?.PARAMS ?? {}).find(([, s]) => (s as { kind: string }).kind === 'visualEffects')
    assert.ok(effects)
    assert.deepEqual(refsOf('zone.atmosphere', { [effects[0]]: [{ id: 'vfx:mist' }, { id: 'light:dusk' }, { id: 'rain' }] }), ['vfx/mist', 'light_rig/dusk'])
  })

  it('a template root nested in another root is not a missing definition', () => {
    const record = { comps: [{ type: 'item', params: { id: 'gone' }, comps: [{ type: 'ability', params: { id: 'inline' } }] }] }
    assert.deepEqual(misfitsOf(record as never, () => false).map((m) => `${m.kind}/${m.id}`), ['game_item/gone'])
  })
})
