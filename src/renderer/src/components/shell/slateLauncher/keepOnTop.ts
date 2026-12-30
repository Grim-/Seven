import type { WidgetContent, WidgetSource } from '@shared/types'
import { engine } from '../../../lib/ipc'
import { useScreenSlates } from '../../../store/screenSlates'

/** Opens a slate that holds the widget itself, so it is on no dashboard and goes when the slate closes. */
function openOwn(widget: WidgetContent): string {
  return useScreenSlates.getState().add({ kind: 'widget', widget }, widget.title)
}

/** Keeps a glance or widget on top in a slate of its own, and gives the slate's id. */
export async function keepSourceOnTop(source: WidgetSource, title: string): Promise<string> {
  return openOwn(await engine('widgets.check', { title, source, view: null, options: null }))
}

/** Makes a new widget of a provider's kind (a note, a list…), keeps it on top, and gives the slate's id. */
export async function keepNewOnTop(kind: string): Promise<string> {
  return openOwn(await engine('widgets.make', { kind }))
}
