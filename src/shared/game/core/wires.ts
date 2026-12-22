import type { Component } from './Component'

export interface WireSignal {
  signal: string
  label: string
}

const collect = (comps: Component[], pick: (c: Component) => WireSignal[]): WireSignal[] => {
  const seen = new Map<string, WireSignal>()
  const walk = (list: Component[]): void => {
    for (const c of list) {
      for (const s of pick(c)) if (s.signal && !seen.has(s.signal)) seen.set(s.signal, s)
      walk(c.comps)
    }
  }
  walk(comps)
  return [...seen.values()]
}

export const emitsOf = (comps: Component[]): WireSignal[] => collect(comps, (c) => c.emits())

/** Every act the pieces offer, as signals a wire can send in. */
export const actsOf = (comps: Component[]): WireSignal[] => collect(comps, (c) => c.acts().map((a) => ({ signal: a.id, label: a.label })))
