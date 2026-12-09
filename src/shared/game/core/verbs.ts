import type { Component } from './Component'

export interface Verb {
  id: string
  label: string
  rank: number
  subject?: string
  key?: string
}

export interface Affordance {
  verb: Verb
  comp: Component
}

export function affordancesOf(comps: Component[]): Affordance[] {
  const all = comps.flatMap((comp) => comp.affordances().map((verb) => ({ verb, comp })))
  all.sort((a, b) => a.verb.rank - b.verb.rank)
  const seen = new Set<string>()
  const keyOf = (v: Verb): string => v.key ?? v.id
  return all.filter((a) => !seen.has(keyOf(a.verb)) && Boolean(seen.add(keyOf(a.verb))))
}

export function verbLabel(verb: Verb, name: string): string {
  return verb.label.replace('{name}', name)
}
