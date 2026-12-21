import { registerGraphType } from '../types'
import type { GraphValue } from '../values'

const strOf = (raw: unknown): string | null => (typeof raw === 'string' ? raw : null)

const refType = (id: string, label: string, tone: 'accent' | 'ok' | 'cyan', order: number, widget: string | null = id) =>
  registerGraphType({
    id,
    label,
    domain: 'ref',
    discrete: true,
    fieldable: false,
    widget,
    tone,
    order,
    inline: (raw): GraphValue | null => (typeof raw === 'string' ? { kind: 'ref', refType: id, id: raw } : null),
    stored: (value) => (value.kind === 'ref' ? value.id : null)
  })

// Scalar text & signal primitives (cyan)
registerGraphType({
  id: 'string',
  label: 'Text',
  domain: 'string',
  discrete: true,
  fieldable: false,
  widget: 'text',
  tone: 'cyan',
  order: 80,
  inline: (raw) => {
    const s = strOf(raw)
    return s !== null ? { kind: 'string', value: s } : null
  },
  stored: (value) => (value.kind === 'string' ? value.value : null)
})

refType('signal', 'Signal', 'cyan', 81, 'text')

// Actors & gameplay packets (accent / amber)
registerGraphType({
  id: 'entity',
  label: 'Entity',
  domain: 'entity',
  discrete: true,
  fieldable: false,
  widget: null,
  tone: 'accent',
  order: 82,
  unfolds: [
    { id: 'id', type: 'string' },
    { id: 'position', type: 'vec2' },
    { id: 'hp', type: 'float' },
    { id: 'maxHp', type: 'float' }
  ]
})

registerGraphType({
  id: 'entityList',
  label: 'Entities',
  domain: 'entityList',
  discrete: true,
  fieldable: false,
  widget: null,
  tone: 'accent',
  order: 83
})

registerGraphType({
  id: 'damage',
  label: 'Damage',
  domain: 'damage',
  fieldable: false,
  widget: 'damage',
  tone: 'accent',
  order: 84,
  unfolds: [
    { id: 'amount', type: 'float' },
    { id: 'type', type: 'damageType' }
  ],
  inline: (raw) => {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return { kind: 'damage', amount: raw, damageType: 'physical' }
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const r = raw as Record<string, unknown>
      const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) ? r.amount : Number(r.amount) || 0
      const damageType = typeof r.damageType === 'string' && r.damageType.trim() ? r.damageType.trim() : 'physical'
      return { kind: 'damage', amount, damageType }
    }
    return null
  },
  stored: (value) => (value.kind === 'damage' ? { amount: value.amount, damageType: value.damageType } : null)
})

refType('damageType', 'Damage Type', 'accent', 85)
refType('item', 'Item', 'accent', 86)
refType('buff', 'Buff', 'accent', 87)
refType('creature', 'Creature', 'accent', 88)
refType('lootTable', 'Loot Table', 'accent', 89)

// World, Maps & Environment (ok / emerald)
refType('mapRef', 'Map', 'ok', 90)
refType('mapGraph', 'Map Graph', 'ok', 91)
refType('weather', 'Weather', 'ok', 92)
refType('mood', 'Mood', 'ok', 92.5)
refType('place', 'Place', 'ok', 93)
refType('region', 'Region', 'ok', 94)
refType('world', 'World', 'ok', 95)
refType('faction', 'Faction', 'ok', 96)
refType('storyboardRef', 'Storyboard', 'ok', 97)
refType('vfxPrefab', 'VFX Prefab', 'ok', 97.5)
