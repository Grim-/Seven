import { useMemo } from 'react'
import { Trash2, X } from 'lucide-react'
import { formatRelative } from '../../lib/format'
import { usePanel } from '../../store/panel'
import { ViewRenderer } from '../../registries/views'
import { EmptyState } from '../ui'
import { useActiveItems } from './useActiveItems'

/** The views agents put in one side panel tab for this chat, newest first. */
export function PanelItems({ tab, empty }: { tab: string; empty: string }) {
  const { panelKey, items } = useActiveItems()
  const shown = useMemo(() => items.filter((i) => i.tab === tab).reverse(), [items, tab])
  if (!shown.length)
    return (
      <div className="p-3">
        <EmptyState title="Nothing here yet">{empty}</EmptyState>
      </div>
    )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center border-b border-line/40 px-2.5 py-1">
        <span className="font-label text-[10px] caps-14 text-faint">{shown.length} item{shown.length === 1 ? '' : 's'}</span>
        <button
          onClick={() => void usePanel.getState().clear(panelKey, tab)}
          className="ml-auto flex items-center gap-1 font-label text-[10px] caps-14 text-dim hover:text-alert"
        >
          <Trash2 className="h-3 w-3" /> Clear
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">
        {shown.map((item) => (
          <div key={item.id} className="flex flex-col border border-line/50 tone-panel-40">
            <div className="flex items-center gap-2 border-b border-line/40 px-2.5 py-1">
              <span className="truncate text-[12px] text-ink">{item.view.title ?? item.module}</span>
              <span className="ml-auto shrink-0 font-ui text-[10px] text-faint">{formatRelative(item.updatedAt)}</span>
              <button title="Remove" onClick={() => void usePanel.getState().remove(panelKey, item.id)} className="text-dim hover:text-alert">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-w-0 p-2">
              <ViewRenderer view={item.view} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
