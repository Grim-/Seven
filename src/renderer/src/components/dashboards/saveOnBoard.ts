import { engine } from '../../lib/ipc'
import type { WidgetSave } from '../../registries/widgets'
import { useDashboards } from '../../store/dashboards'

/** Saves changes to a widget that is on a dashboard. */
export function saveOnBoard(dashboardId: string, widgetId: string): WidgetSave {
  return async (patch) => {
    const updated = await engine('widgets.update', { dashboardId, widgetId, ...patch })
    useDashboards.getState().onChanged(updated.id, updated)
  }
}
