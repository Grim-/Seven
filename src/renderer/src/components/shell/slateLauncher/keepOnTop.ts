import type { Dashboard, WidgetSource } from '@shared/types'
import { engine } from '../../../lib/ipc'
import { useDashboards } from '../../../store/dashboards'
import { useScreenSlates } from '../../../store/screenSlates'

const SLATE_BOARD = 'Slates'

/** The board that holds widgets kept on top, so they save their settings like any board widget. */
async function slateBoard(): Promise<Dashboard> {
  const have = useDashboards.getState().list.find((d) => d.name === SLATE_BOARD)
  if (have) return have
  const made = await engine('dashboards.create', { name: SLATE_BOARD, icon: 'layers', onToolbar: false })
  useDashboards.getState().onChanged(made.id, made)
  return made
}

function openNewest(before: Dashboard, after: Dashboard, title: string): void {
  useDashboards.getState().onChanged(after.id, after)
  const known = new Set(before.widgets.map((w) => w.id))
  const added = after.widgets.find((w) => !known.has(w.id)) ?? after.widgets.at(-1)
  if (added) useScreenSlates.getState().add({ kind: 'widget', dashboardId: after.id, widgetId: added.id }, added.title || title)
}

/** Keeps a glance or widget on top: adds it to the Slates board and opens it as a slate. */
export async function keepSourceOnTop(source: WidgetSource, title: string): Promise<void> {
  const board = await slateBoard()
  openNewest(board, await engine('widgets.add', { dashboardId: board.id, title: null, source, view: null, options: null }), title)
}

/** Makes a new widget of a provider's kind (a note, a list…) and keeps it on top. */
export async function keepNewOnTop(kind: string, title: string): Promise<void> {
  const board = await slateBoard()
  openNewest(board, await engine('widgets.create', { dashboardId: board.id, kind }), title)
}
