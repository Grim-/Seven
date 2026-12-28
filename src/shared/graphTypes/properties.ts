import { inlineKey, modeKey, rampKey, type GraphDoc, type GraphNodeSpec, type MapInputSpec } from './graph'
import type { PlacedGraphDoc, PlacedNodeDoc } from './placed'
import { graphTypeRegistry, type GraphTypeDef, type PortType } from './types'
import type { GraphValue } from './values'

/**
 * A graph's property: a named setting of one of the graph types, set by whatever runs the graph (a
 * Subgraph node, a recipe runner) and given inside it by the Value nodes bound to it. `value` is the default, as
 * the type's control stores it.
 */
export interface GraphProperty {
  id: string
  name: string
  type: string
  value?: unknown
  hint?: string
  /** Heading it is listed under where the graph is run. */
  section?: string
  /** The range its control scrubs over (number types). */
  span?: { min: number; max: number; step?: number }
  /** Shown and set by whatever runs the graph (a Subgraph node, a recipe runner); otherwise only the graph itself uses it. */
  exposed?: boolean
}

/** Node param key of a Value node naming the graph property it is bound to (set where it is placed, never typed in). */
export const PROPERTY_PARAM = '$property'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

function cleanSpan(v: unknown): GraphProperty['span'] {
  if (!isObj(v) || !finite(v.min) || !finite(v.max)) return undefined
  return { min: v.min as number, max: v.max as number, ...(finite(v.step) ? { step: v.step as number } : {}) }
}

/** A stored or imported list of properties made safe to use: each needs an id, a name and a type; ids are kept unique. */
export function cleanGraphProperties(raw: unknown): GraphProperty[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap((p): GraphProperty[] => {
    if (!isObj(p)) return []
    const id = text(p.id)
    const name = text(p.name)
    const type = text(p.type)
    if (!id || !name || !type || seen.has(id)) return []
    seen.add(id)
    const hint = text(p.hint)
    const section = text(p.section)
    const span = cleanSpan(p.span)
    return [
      {
        id,
        name,
        type,
        ...(p.value !== undefined ? { value: p.value } : {}),
        ...(hint ? { hint } : {}),
        ...(section ? { section } : {}),
        ...(span ? { span } : {}),
        ...(p.exposed === true ? { exposed: true } : {})
      }
    ]
  })
}

/** The property a Value node with these settings is bound to, in `graph`; null when it is bound to none there. */
export const propertyOf = (graph: GraphDoc | undefined, params: Record<string, unknown>): GraphProperty | null =>
  graph?.properties?.find((p) => p.id === params[PROPERTY_PARAM]) ?? null

/** A property as an input: what a Subgraph node or a recipe runner shows and sets for it, starting at its default. */
export const propertyInput = (p: GraphProperty): MapInputSpec => ({
  id: p.id,
  label: p.name,
  type: { type: p.type },
  optional: true,
  ...(p.value !== undefined ? { stored: p.value } : {}),
  ...(p.hint ? { hint: p.hint } : {}),
  ...(p.section ? { section: p.section } : {}),
  ...(p.span ? { span: p.span } : {})
})

/** A graph's exposed properties as inputs, in its order: what whatever runs it shows and sets. */
export const propertyInputs = (graph: Pick<GraphDoc, 'properties'>): MapInputSpec[] => (graph.properties ?? []).filter((p) => p.exposed).map(propertyInput)

/** `graph` with its exposed properties set to `values` (by property id, as their controls hold them); the rest keep their defaults. */
export function withPropertyValues<G extends GraphDoc>(graph: G, values: Readonly<Record<string, unknown>>): G {
  if (!graph.properties?.some((p) => p.exposed && values[p.id] !== undefined)) return graph
  return { ...graph, properties: graph.properties.map((p) => (p.exposed && values[p.id] !== undefined ? { ...p, value: values[p.id] } : p)) }
}

/** The input where a graph that takes a value is given it when it runs inside another (a Subgraph); never a property id (those never start with `_`). */
export const GIVEN_PORT = '_given'

/** The input for what a graph takes (`graphTakes`): none when it takes nothing. */
export const givenInputs = (takes: PortType | null): MapInputSpec[] =>
  takes ? [{ id: GIVEN_PORT, label: `${graphTypeRegistry.get(takes.type)?.label ?? takes.type} in`, type: takes, hint: 'What this graph changes' }] : []

/** The value a property has in a run: what the caller gave it, else its own default; null when it has neither. */
export const propertyValue = (p: GraphProperty, given: GraphValue | undefined): GraphValue | null =>
  (p.exposed ? given : undefined) ?? (p.value === undefined ? null : (graphTypeRegistry.get(p.type)?.inline?.(p.value) ?? null))

/** A property id not used in `graph` yet, from its name. */
export function newPropertyId(graph: GraphDoc, name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'property'
  const taken = new Set((graph.properties ?? []).map((p) => p.id))
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}_${i}`
  return id
}

/** The Value node a board places for a property of `type`: the first by order of its Value nodes of that type. */
export function valueNodeFor<D extends GraphNodeSpec>(defs: readonly D[], type: string): D | undefined {
  return [...defs].filter((d) => d.valueType === type).sort((a, b) => (a.order ?? 100) - (b.order ?? 100))[0]
}

/** The types a board's properties can be: those it has a Value node for, in the registry's order. */
export function propertyTypes(defs: readonly GraphNodeSpec[]): GraphTypeDef[] {
  const held = new Set(defs.flatMap((d) => (d.valueType ? [d.valueType] : [])))
  return graphTypeRegistry.list().filter((t) => held.has(t.id))
}

const ownValueKeys = [inlineKey(''), modeKey(''), rampKey('')]

/**
 * `graph` with the Value node `nodeId` made into a new property (`made`, named and starting at the node's value)
 * and bound to it: the node loses its own value, its label and the wires into it, since the property gives its value now.
 */
export function makeNodeProperty<N extends PlacedNodeDoc, G extends PlacedGraphDoc<N>>(graph: G, nodeId: string, made: Omit<GraphProperty, 'id'>): { graph: G; id: string } {
  const id = newPropertyId(graph, made.name)
  const nodes = graph.nodes.map((n) => {
    if (n.id !== nodeId) return n
    const params = Object.fromEntries(Object.entries(n.params).filter(([k]) => !ownValueKeys.some((prefix) => k.startsWith(prefix))))
    const bound: N = { ...n, params: { ...params, [PROPERTY_PARAM]: id } }
    delete bound.label
    return bound
  })
  return { graph: { ...graph, nodes, edges: graph.edges.filter((e) => e.toNodeId !== nodeId), properties: [...(graph.properties ?? []), { id, ...made }] }, id }
}

/** The property a Value node is bound to, its id; undefined when it holds its own value. */
export const boundProperty = (params: Record<string, unknown>): string | undefined =>
  typeof params[PROPERTY_PARAM] === 'string' && params[PROPERTY_PARAM] ? (params[PROPERTY_PARAM] as string) : undefined
