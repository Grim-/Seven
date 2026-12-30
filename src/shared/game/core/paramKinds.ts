import type { ParamKind, ParamSpec } from './params'

/** A JSON schema for one param, as agent tools describe it. */
export type ParamJsonSchema = { [key: string]: unknown }

/** Where the refs a param value holds are reported, and how nested things are walked. */
export interface RefWalk {
  /** A game definition, by its template kind. */
  template(kind: string | undefined, id: unknown): void
  /** A library entry, by its kind. */
  entry(kind: string | undefined, id: unknown): void
  components(list: unknown): void
  conditions(list: unknown): void
  board(board: Record<string, unknown>): void
}

/** How the refs a param value holds are replaced (on import), and how nested things are swapped. */
export interface RefSwap {
  entry(id: string, kind: string): string
  components(list: unknown): unknown
  conditions(list: unknown): unknown
  board(board: Record<string, unknown>): unknown
}

/** The Logic Board input a param is wired and set through: a registered port type, and what narrows its control. */
export interface ParamPort {
  type: string
  choices?: readonly { value: string; label: string }[]
  span?: { min: number; max: number; step?: number }
  /** Set in the param's own editor, which offers more than the type's (a formula takes stats, not only dice). */
  ownEditor?: boolean
}

/** What one param kind does with its values: clean them, describe them to agents, and name the entries they refer to. */
export interface ParamKindDef {
  /**
   * Its input on a Logic Board. Left out, a param naming an entry (`names`) takes the port type of that entry kind, and
   * any other is set on the node in its own editor.
   */
  port?: (spec: ParamSpec) => ParamPort
  /** The cleaned value; never given `undefined` or `null`. Without it a value is kept only as a string. */
  clean?: (spec: ParamSpec, raw: unknown) => unknown
  /** Its agent schema, without the description; `of` gives a nested param's. Without it a value is a string. */
  schema?: (spec: ParamSpec, of: (spec: ParamSpec) => ParamJsonSchema) => ParamJsonSchema
  refs?: (spec: ParamSpec, value: unknown, walk: RefWalk) => void
  swap?: (spec: ParamSpec, value: unknown, swap: RefSwap) => unknown
  /** The entry kind a plain value of this param names, for board exports. */
  names?: (spec: ParamSpec) => string | undefined
}

const kinds = new Map<ParamKind, ParamKindDef>()

export function registerParamKind(kind: ParamKind, def: ParamKindDef): void {
  kinds.set(kind, def)
}

export function paramKind(kind: ParamKind): ParamKindDef | null {
  return kinds.get(kind) ?? null
}

export function cleanParamValue(spec: ParamSpec, raw: unknown): unknown {
  if (raw === undefined || raw === null) return spec.default
  const clean = paramKind(spec.kind)?.clean
  if (clean) return clean(spec, raw)
  return typeof raw === 'string' ? raw : spec.default
}

export function paramSchema(spec: ParamSpec): ParamJsonSchema {
  return paramKind(spec.kind)?.schema?.(spec, paramSchema) ?? { type: ['string', 'null'] }
}

export function paramRefs(spec: ParamSpec, value: unknown, walk: RefWalk): void {
  paramKind(spec.kind)?.refs?.(spec, value, walk)
}

export function swapParamRefs(spec: ParamSpec, value: unknown, swap: RefSwap): unknown {
  const fn = paramKind(spec.kind)?.swap
  return fn ? fn(spec, value, swap) : value
}

export function paramNames(spec: ParamSpec): string | undefined {
  return paramKind(spec.kind)?.names?.(spec)
}
