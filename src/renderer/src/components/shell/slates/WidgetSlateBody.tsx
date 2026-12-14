import { LayoutDashboard } from 'lucide-react'
import { useDashboards } from '../../../store/dashboards'
import { WidgetBody } from '../../dashboards/WidgetBody'
import { EmptyState } from '../../ui'
import { registerSlateBody, type SlateBodyProps } from './registry'

function Widget({ slate }: SlateBodyProps) {
  const boardId = typeof slate.body.dashboardId === 'string' ? slate.body.dashboardId : ''
  const widgetId = typeof slate.body.widgetId === 'string' ? slate.body.widgetId : ''
  const dashboard = useDashboards((s) => s.list.find((d) => d.id === boardId))
  const widget = dashboard?.widgets.find((w) => w.id === widgetId)
  if (!dashboard || !widget) return <EmptyState title="Gone">That widget is no longer on its board.</EmptyState>
  const isSpeakingHead = widget.source.kind === 'tool' && widget.source.tool === 'speaking_head'
  return (
    <div className={isSpeakingHead ? 'flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-transparent' : 'h-full overflow-y-auto'}>
      <WidgetBody dashboard={dashboard} widget={widget} compact />
    </div>
  )
}

registerSlateBody('widget', { tag: 'WIDGET', icon: <LayoutDashboard />, Body: Widget })
