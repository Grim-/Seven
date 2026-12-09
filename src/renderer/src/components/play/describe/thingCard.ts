import { affordancesOf, verbLabel, type Component, type TooltipRow } from '@shared/game/core'

export interface ThingCard {
  title: string
  subtitle?: string
  image?: string | null
  text?: string
  rows: TooltipRow[]
  verbs: string[]
}

export function componentDetails(comps: Component[], name: string): Pick<ThingCard, 'rows' | 'verbs'> {
  return {
    rows: comps.flatMap((c) => c.tooltipRows()),
    verbs: affordancesOf(comps).map(({ verb }) => verbLabel(verb, name))
  }
}
