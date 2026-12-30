import type { Component, ComponentRecord } from './Component'
import type { ParamSchema } from './params'

export interface ComponentClass {
  /** Components edited through their own dedicated UI (not offered in the generic Add Piece picker). */
  readonly AUTHORING?: string
  /** Set while nothing in play reads this piece yet: why, in a few words. It is offered under Not built yet. */
  readonly NOT_BUILT?: string
  readonly type: string
  readonly DESCRIPTION: string
  readonly PARAMS: ParamSchema
  new (params: Record<string, unknown>, uid?: string): Component
}

export interface ComponentDef {
  type: string
  [param: string]: unknown
}

const types = new Map<string, ComponentClass>()
const typeListeners = new Set<() => void>()
const typesChanged = () => {
  for (const fn of [...typeListeners]) fn()
}

/** Registers a component type; returns what takes it away again. */
export function registerComponent(Class: ComponentClass): () => void {
  types.set(Class.type, Class)
  typesChanged()
  return () => {
    if (types.get(Class.type) !== Class) return
    types.delete(Class.type)
    typesChanged()
  }
}

/** Calls `fn` whenever a component type comes or goes; returns the unsubscribe. */
export function onComponentTypes(fn: () => void): () => void {
  typeListeners.add(fn)
  return () => typeListeners.delete(fn)
}

export function componentClass(type: string): ComponentClass | null {
  return types.get(type) ?? null
}

export function componentTypes(): ComponentClass[] {
  return [...types.values()]
}

export function createComponent(def: ComponentDef): Component | null {
  const Class = componentClass(def.type)
  if (!Class) return null
  const { type: _type, comps, ...params } = def
  const comp = new Class(params)
  for (const child of Array.isArray(comps) ? (comps as ComponentDef[]) : []) {
    const made = createComponent(child)
    if (made) comp.add(made)
  }
  return comp
}

export function createComponents(defs: readonly ComponentDef[] | null | undefined): Component[] {
  return (defs ?? []).map((def) => createComponent(def)).filter((c): c is Component => c !== null)
}

export function restoreComponent(record: ComponentRecord): Component | null {
  const Class = componentClass(record.type)
  if (!Class) return null
  const comp = new Class(record.params, record.uid)
  comp.fromJSON(record)
  for (const child of record.comps) {
    const made = restoreComponent(child)
    if (made) comp.add(made)
  }
  return comp
}

const humanize = (type: string): string => {
  const last = type.split('.').pop() ?? type
  const words = last.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A piece's name for people: its own label, or its type made readable. */
export function pieceName(type: string): string {
  const label = (componentClass(type) as { LABEL?: string } | null)?.LABEL
  return label ?? humanize(type)
}

/** A piece list's names for people, comma separated ('' when empty). */
export function pieceNames(comps: readonly ComponentDef[] = []): string {
  return comps.map((c) => pieceName(c.type)).join(', ')
}
