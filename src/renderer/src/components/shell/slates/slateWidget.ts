import type { Dashboard, WidgetContent } from '@shared/types'
import { engine } from '../../../lib/ipc'
import type { WidgetOnShow, WidgetSave } from '../../../registries/widgets'
import { useDashboards } from '../../../store/dashboards'
import { useScreenSlates, type ScreenSlate, type SlateBody } from '../../../store/screenSlates'
import { saveOnBoard } from '../../dashboards/saveOnBoard'

export interface SlateWidget {
  widget: WidgetOnShow
  /** The dashboard it was opened from; null when the slate holds the widget itself. */
  dashboard: Dashboard | null
  save: WidgetSave
}

/** The widget a slate holds itself, if it does. */
export function ownWidget(body: SlateBody): WidgetContent | null {
  return body.widget && typeof body.widget === 'object' ? (body.widget as WidgetContent) : null
}

/** Saves changes to the widget a slate holds itself. */
export function saveInSlate(slateId: string): WidgetSave {
  return async (patch) => {
    const held = useScreenSlates.getState().slates.find((s) => s.id === slateId)
    const widget = held && ownWidget(held.body)
    if (!widget) return
    const next = await engine('widgets.check', { ...widget, ...patch })
    const { slates, place } = useScreenSlates.getState()
    const slate = slates.find((s) => s.id === slateId)
    if (slate) place(slateId, { title: next.title, body: { ...slate.body, widget: next } })
  }
}

/** The widget a slate shows: its own, or one it was opened from a dashboard to show. */
export function useSlateWidget({ id, body }: ScreenSlate): SlateWidget | null {
  const dashboard = useDashboards((s) => s.list.find((d) => d.id === body.dashboardId)) ?? null
  const own = ownWidget(body)
  if (own) return { widget: { ...own, id }, dashboard: null, save: saveInSlate(id) }
  const widget = dashboard?.widgets.find((w) => w.id === body.widgetId)
  return dashboard && widget ? { widget, dashboard, save: saveOnBoard(dashboard.id, widget.id) } : null
}
