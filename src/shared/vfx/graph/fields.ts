import { BoolInPort, FloatInPort, IntInPort, RangeInPort, Vec2InPort, VfxInputPort } from '../ports'
import type { ExtensionParamField } from '../../extensions/paramSchema'
import { graphTypeRegistry, inlineKey, numberValue, type GraphValue, type MapInputSpec } from '../../graphTypes'
import type { VfxNodeIO } from '../../extensions/vfx/nodes'

type Config = Record<string, unknown>

/**
 * One port of a VFX node and where its value goes in the config it writes. One key holds the value as
 * its control stores it; several take a list's items in order (a min / max range); `spread` takes an
 * object's keys (a sprite). `group` is the object inside the config it goes in (`params`, `shape`…).
 * An unset port writes nothing: the runtime then plays its own value (the port's `placeholder`).
 */
export interface ConfigField {
  input: MapInputSpec
  keys: readonly string[]
  spread?: boolean
  group?: string
}

/** A setting of a VFX node (a choice, a name) written as it is into `key` of the config (or of its `group`). */
export interface ChoiceField {
  field: ExtensionParamField
  key: string
  group?: string
}

const groupOf = (config: Config, group: string | undefined): Config => {
  if (!group) return config
  const inner = (config[group] ??= {}) as Config
  return inner
}

const sourceOf = (source: Config, group: string | undefined): Config | null => {
  if (!group) return source
  const inner = source[group]
  return inner && typeof inner === 'object' && !Array.isArray(inner) ? (inner as Config) : null
}

/** Writes every set port into the config, as its type stores it. */
export function writeFields(io: VfxNodeIO, fields: readonly ConfigField[], config: Config): void {
  for (const f of fields) {
    const value = io.input(f.input.id)
    const raw = value ? graphTypeRegistry.get(f.input.type.type)?.stored?.(value) : undefined
    if (raw === undefined || raw === null) continue
    const target = groupOf(config, f.group)
    if (f.spread && typeof raw === 'object' && !Array.isArray(raw)) Object.assign(target, raw)
    else if (f.keys.length > 1 && Array.isArray(raw)) f.keys.forEach((k, i) => (target[k] = raw[i]))
    else target[f.keys[0]] = raw
  }
}

/** Writes every setting into the config as it is. */
export function writeChoices(io: VfxNodeIO, choices: readonly ChoiceField[], config: Config): void {
  for (const c of choices) {
    const value = io.param(c.field.id)
    if (value !== undefined && value !== '') groupOf(config, c.group)[c.key] = value
  }
}

/** The node settings that make a node's ports and settings give back `source`: the reverse of `writeFields` / `writeChoices`. */
export function paramsOfConfig(source: Config, fields: readonly ConfigField[], choices: readonly ChoiceField[]): Config {
  const params: Config = {}
  for (const f of fields) {
    const src = sourceOf(source, f.group)
    if (!src) continue
    let raw: unknown
    if (f.spread) {
      const picked = Object.fromEntries(f.keys.filter((k) => src[k] !== undefined).map((k) => [k, src[k]]))
      raw = Object.keys(picked).length ? picked : undefined
    } else if (f.keys.length > 1) {
      raw = f.keys.every((k) => src[k] !== undefined) ? f.keys.map((k) => src[k]) : undefined
    } else raw = src[f.keys[0]]
    if (raw !== undefined) params[inlineKey(f.input.id)] = raw
  }
  for (const c of choices) {
    const value = sourceOf(source, c.group)?.[c.key]
    if (value !== undefined) params[c.field.id] = value
  }
  return params
}

/** A float / vector value of `type` from numbers, for a placeholder. */
const numbers = (type: string, lanes: readonly number[]): GraphValue => numberValue(type, [...lanes])

/**
 * An optional VFX input: unset writes nothing, and its control shows `placeholder`. A setting of the node,
 * so it folds under Settings (or its own `section`) until the node is unfolded or it is wired, as map nodes' do.
 */
export function vfxInput(id: string, label: string, type: string, placeholder?: GraphValue, extra: Partial<MapInputSpec> = {}): MapInputSpec {
  return new VfxInputPort(id, label, type, {
    optional: true,
    section: 'Settings',
    ...(placeholder ? { placeholder } : {}),
    ...extra
  })
}

export const floatField = (key: string, label: string, shown: number, span?: MapInputSpec['span'], extra: Partial<ConfigField> = {}): ConfigField => ({
  input: new FloatInPort(extra.group ? `${extra.group}:${key}` : key, label, shown, { section: 'Settings', ...(span ? { span } : {}) }),
  keys: [key],
  ...extra
})

export const intField = (key: string, label: string, shown: number, span?: MapInputSpec['span'], extra: Partial<ConfigField> = {}): ConfigField => ({
  input: new IntInPort(extra.group ? `${extra.group}:${key}` : key, label, shown, { section: 'Settings', ...(span ? { span } : {}) }),
  keys: [key],
  ...extra
})

export const vec2Field = (
  key: string,
  label: string,
  shown: readonly [number, number],
  span?: MapInputSpec['span'],
  extra: Partial<ConfigField> & { section?: string; partLabels?: readonly string[]; hint?: string } = {}
): ConfigField => {
  const { section, partLabels, hint, ...rest } = extra
  return {
    input: new Vec2InPort(rest.group ? `${rest.group}:${key}` : key, label, shown, {
      section: section ?? 'Settings',
      ...(partLabels ? { partLabels } : {}),
      ...(span ? { span } : {}),
      ...(hint ? { hint } : {})
    }),
    keys: [key],
    ...rest
  }
}

export const rangeField = (id: string, label: string, keys: readonly [string, string], shown: readonly [number, number], span?: MapInputSpec['span']): ConfigField => ({
  input: new RangeInPort(id, label, shown, { section: 'Settings', ...(span ? { span } : {}) }),
  keys
})

export const boolField = (key: string, label: string, shown: boolean): ConfigField => ({
  input: new BoolInPort(key, label, shown, { section: 'Settings' }),
  keys: [key]
})

export const valueField = (key: string, label: string, type: string, shown?: GraphValue): ConfigField => ({ input: vfxInput(key, label, type, shown), keys: [key] })

/**
 * A registered class's settings (a spawn shape's, a behaviour's) as ports and settings: numbers, ranges,
 * toggles, colours and curves become ports; choices and text stay settings. Ids get `prefix` so they
 * never clash with the node's own; values go in `group` of the config.
 */
export function fieldsOfParams(params: readonly ExtensionParamField[], prefix = '', group?: string): { fields: ConfigField[]; choices: ChoiceField[] } {
  const fields: ConfigField[] = []
  const choices: ChoiceField[] = []
  const id = (p: ExtensionParamField) => `${prefix}${p.id}`
  for (const p of params) {
    const extra = { ...(p.hint ? { hint: p.hint } : {}), ...(p.group ? { section: p.group } : {}) }
    const port = (PARAM_PORTS[p.kind] as ((field: ExtensionParamField) => ParamPort) | undefined)?.(p)
    if (!port) {
      choices.push({ field: { ...p, id: id(p) } as ExtensionParamField, key: p.id, group })
      continue
    }
    const extraPort = { ...extra, ...(port.span ? { span: port.span } : {}), ...(port.partLabels ? { partLabels: port.partLabels } : {}) }
    fields.push({ input: vfxInput(id(p), p.label, port.type, port.shown, extraPort), keys: port.keys ?? [p.id], group })
  }
  return { fields, choices }
}

interface ParamPort {
  type: string
  shown?: GraphValue
  span?: MapInputSpec['span']
  keys?: readonly string[]
  partLabels?: readonly string[]
}

type ParamOf<K extends ExtensionParamField['kind']> = Extract<ExtensionParamField, { kind: K }>
const spanOfParam = (p: { min: number; max: number; step?: number }) => ({ min: p.min, max: p.max, ...(p.step ? { step: p.step } : {}) })
const pairPort = (p: ParamOf<'vec2'> | ParamOf<'range'>, partLabels?: readonly string[]): ParamPort => ({
  type: 'vec2',
  shown: numbers('vec2', p.default),
  span: spanOfParam(p),
  ...(p.keys ? { keys: p.keys } : {}),
  ...(partLabels ? { partLabels } : {})
})

/** The port each kind of registered setting becomes; a kind not listed stays a setting. */
const PARAM_PORTS: { [K in ExtensionParamField['kind']]?: (p: ParamOf<K>) => ParamPort } = {
  number: (p) => ({ type: 'float', shown: numbers('float', [p.default]), span: spanOfParam(p) }),
  range: (p) => pairPort(p, ['Min', 'Max']),
  vec2: (p) => pairPort(p, p.labels),
  boolean: (p) => ({ type: 'bool', shown: numbers('bool', [p.default ? 1 : 0]) }),
  color: (p) => ({ type: 'vfxColor', shown: { kind: 'vfxColor', color: p.default } }),
  curve: (p) => ({ type: 'curve', shown: { kind: 'curve', stops: p.default } }),
  colorStops: (p) => ({ type: 'gradient', shown: { kind: 'gradient', stops: p.default } })
}
