import { numberValue, type GraphInputSpec } from '../../graphTypes'
import type { ExtensionParamField } from '../paramSchema'
import type { MapGeneratorArchetype, MapGeneratorFieldSpec } from './registry'

export interface PairedMinMax {
  kind: 'range'
  key: string
  label: string
  minField: MapGeneratorFieldSpec
  maxField: MapGeneratorFieldSpec
}

export interface SingleFieldEntry {
  kind: 'single'
  field: MapGeneratorFieldSpec
}

export type ArchetypeFieldEntry = PairedMinMax | SingleFieldEntry

export function pairMinMaxFields(fields: readonly MapGeneratorFieldSpec[]): ArchetypeFieldEntry[] {
  const byId = new Map(fields.map((f) => [f.id, f]))
  const consumed = new Set<string>()
  const out: ArchetypeFieldEntry[] = []

  for (const f of fields) {
    if (consumed.has(f.id)) continue
    if (!f.kind && f.id.startsWith('min')) {
      const suffix = f.id.slice(3)
      const maxField = byId.get(`max${suffix}`)
      if (maxField && !maxField.kind) {
        consumed.add(f.id)
        consumed.add(maxField.id)
        const baseLabel = f.label.replace(/^Min\s+/i, '').trim() || suffix
        out.push({
          kind: 'range',
          key: `${f.id}:${maxField.id}`,
          label: baseLabel.charAt(0).toUpperCase() + baseLabel.slice(1),
          minField: f,
          maxField
        })
        continue
      }
    }
    out.push({ kind: 'single', field: f })
  }
  return out
}

function numberDefault(defaults: Record<string, unknown>, f: MapGeneratorFieldSpec): number {
  const v = defaults[f.id]
  return typeof v === 'number' ? v : f.min ?? 0
}

/**
 * An archetype's fields as a node's inputs (numbers, low–high pairs as a Vector2, toggles as a Bool)
 * and settings (weighted mixes, which wire per item in a WeightRibbon).
 */
/** A published set of fields and their defaults: a generator's, or a node's own (Climate). */
export type NodeFieldSet = Pick<MapGeneratorArchetype, 'fields' | 'defaultConfig'>

export function archetypeNodeFields(archetype: NodeFieldSet): { inputs: GraphInputSpec[]; params: ExtensionParamField[] } {
  const defaults = archetype.defaultConfig
  const inputs: GraphInputSpec[] = []
  const params: ExtensionParamField[] = []
  for (const entry of pairMinMaxFields(archetype.fields)) {
    if (entry.kind === 'range') {
      const { minField, maxField } = entry
      const lo = numberDefault(defaults, minField)
      inputs.push({
        id: minField.id,
        label: entry.label,
        hint: `${minField.description || maxField.description || ''} X = low, Y = high.`.trim(),
        section: minField.group,
        type: { type: 'vec2', rank: 'value' },
        default: numberValue('vec2', [lo, Math.max(lo, numberDefault(defaults, maxField))]),
        span: { min: minField.min ?? 0, max: maxField.max ?? 100, step: minField.step ?? 1 }
      })
      continue
    }
    const f = entry.field
    if (f.kind === 'weights') {
      const def = defaults[f.id]
      params.push({
        kind: 'weights',
        id: f.id,
        label: f.label,
        items: f.items ?? [],
        maxWeight: f.max ?? 10,
        default: def && typeof def === 'object' ? { ...(def as Record<string, number>) } : {},
        group: f.group,
        hint: f.description
      })
      continue
    }
    const toggle = f.kind === 'toggle'
    const whole = Number.isInteger(f.step ?? 1)
    const type = toggle ? 'bool' : whole ? 'int' : 'float'
    const value = toggle ? (defaults[f.id] === false ? 0 : 1) : numberDefault(defaults, f)
    inputs.push({
      id: f.id,
      label: f.label,
      hint: f.description,
      section: f.group,
      type: { type, rank: 'value' },
      default: numberValue(type, [value]),
      span: toggle ? undefined : { min: f.min ?? 0, max: f.max ?? 100, step: f.step ?? 1 }
    })
  }
  return { inputs, params }
}

/** The config an archetype runs with, from a node's inputs (`read(id, lane)`) and settings. */
export function archetypeNodeConfig(
  archetype: NodeFieldSet,
  params: Record<string, unknown>,
  read: (id: string, lane: number) => number | null
): Record<string, unknown> {
  const config: Record<string, unknown> = structuredClone(archetype.defaultConfig)
  for (const entry of pairMinMaxFields(archetype.fields)) {
    if (entry.kind === 'range') {
      const lo = read(entry.minField.id, 0)
      const hi = read(entry.minField.id, 1)
      if (lo !== null) config[entry.minField.id] = Math.min(lo, hi ?? lo)
      if (hi !== null) config[entry.maxField.id] = Math.max(hi, lo ?? hi)
      continue
    }
    const f = entry.field
    if (f.kind === 'weights') {
      const raw = params[f.id]
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) config[f.id] = { ...(raw as Record<string, number>) }
      continue
    }
    const v = read(f.id, 0)
    if (v === null) continue
    config[f.id] = f.kind === 'toggle' ? v > 0 : Number.isInteger(f.step ?? 1) ? Math.round(v) : v
  }
  return config
}
