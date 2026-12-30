import { useMemo, type ReactNode } from 'react'
import type { WidgetSource } from '@shared/types'
import { widgetUiOf } from '../../registries/widgets'
import { useTools } from '../../store/tools'
import { useWidgetInfo } from '../../store/widgetInfo'

/** One thing that can be put on a board or kept on top: a glance or a widget from a provider. */
export interface WidgetChoice {
  key: string
  /** The provider it comes from, and the view it opens in. */
  kind: string
  view: string
  title: string
  heading: string
  tag: string
  icon: ReactNode
  source: () => WidgetSource | null
}

/** A provider's "make a new one" action (a new note, a new list…). */
export interface WidgetCreate {
  kind: string
  label: string
  icon: ReactNode | undefined
}

/**
 * Everything the providers offer, glances (`tool` providers) or widgets (the rest), with modules
 * that are off left out. Boards (`AddPicker`) and the slate launcher both list from this.
 */
export function useWidgetChoices(only: 'glances' | 'widgets'): { choices: WidgetChoice[]; creates: WidgetCreate[] } {
  const modules = useTools((s) => s.list)
  const providers = useWidgetInfo((s) => s.providers)
  return useMemo(() => {
    const scoped = providers.filter((p) => (only === 'glances' ? p.kind === 'tool' : p.kind !== 'tool'))
    const choices: WidgetChoice[] = []
    for (const p of scoped) {
      const ui = widgetUiOf(p.kind)?.choices
      if (!ui) continue
      for (const c of p.choices ?? []) {
        if (c.module && !modules.some((m) => m.id === c.module && m.state === 'on')) continue
        choices.push({ key: `${p.kind}:${c.id}`, kind: p.kind, view: p.defaultView, title: c.label, heading: ui.heading, tag: ui.meta.toUpperCase(), icon: ui.icon, source: () => ui.source(c.id) ?? null })
      }
    }
    const creates: WidgetCreate[] = scoped.filter((p) => p.create).map((p) => ({ kind: p.kind, label: p.create as string, icon: widgetUiOf(p.kind)?.createIcon }))
    return { choices, creates }
  }, [providers, modules, only])
}
