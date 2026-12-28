import { graphTypeRegistry } from './types'
import type { GraphProperty } from './properties'
import type { GraphValue } from './values'

/** Stored per-instance or per-template overrides for a graph's exposed `GraphProperty` fields, keyed by property id. */
export type PropertyOverrides = Record<string, unknown>

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** Cleans a persisted property overrides map, returning `undefined` when empty. */
export function cleanPropertyOverrides(raw: unknown): PropertyOverrides | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: PropertyOverrides = {}
  let count = 0
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.trim()
    if (!key || FORBIDDEN_KEYS.has(key) || v === undefined) continue
    out[key] = v
    count++
  }
  return count > 0 ? out : undefined
}

/**
 * Merges ordered override layers (e.g. template overrides first, then placed instance overrides).
 * Keys absent or `undefined` in later layers inherit from earlier layers (and ultimately from the graph's default).
 */
export function mergePropertyOverrides(
  ...layers: readonly (PropertyOverrides | undefined | null)[]
): PropertyOverrides | undefined {
  const out: PropertyOverrides = {}
  let count = 0
  for (const layer of layers) {
    if (!layer) continue
    for (const [k, v] of Object.entries(layer)) {
      if (FORBIDDEN_KEYS.has(k) || v === undefined) continue
      out[k] = v
      count++
    }
  }
  return count > 0 ? out : undefined
}

/**
 * Converts stored `PropertyOverrides` into typed `GraphValue` inputs for `evaluateLogicBoard` / `evaluateGraph`.
 * Only exposed properties present in `overrides` are emitted; omitted properties automatically keep the graph's live default.
 */
export function propertyOverridesToGraphInputs(
  properties: readonly GraphProperty[] | undefined,
  overrides: PropertyOverrides | undefined
): Record<string, GraphValue> {
  if (!properties?.length || !overrides) return {}
  const out: Record<string, GraphValue> = {}
  for (const prop of properties) {
    if (!prop.exposed) continue
    const raw = overrides[prop.id]
    if (raw === undefined) continue
    const def = graphTypeRegistry.get(prop.type)
    const val = def?.inline?.(raw)
    if (val) out[prop.id] = val
  }
  return out
}
