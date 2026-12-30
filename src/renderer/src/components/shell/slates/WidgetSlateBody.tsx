import { LayoutDashboard } from 'lucide-react'
import { WidgetBody } from '../../dashboards/WidgetBody'
import { WidgetEditor } from '../../dashboards/WidgetEditor'
import { WidgetPicture } from '../../dashboards/WidgetPicture'
import { EmptyState } from '../../ui'
import { registerSlateBody, type SlateBodyProps, type SlateSettingsProps } from './registry'
import { useSlateWidget } from './slateWidget'

function Widget({ slate }: SlateBodyProps) {
  const shown = useSlateWidget(slate)
  if (!shown) return <EmptyState title="Gone">That widget is no longer on its board.</EmptyState>
  const { widget, dashboard, save } = shown
  const isSpeakingHead = widget.source.kind === 'tool' && widget.source.tool === 'speaking_head'
  return (
    <div className={isSpeakingHead ? 'flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-transparent' : 'h-full overflow-y-auto'}>
      {dashboard ? <WidgetBody dashboard={dashboard} widget={widget} compact /> : <WidgetBody dashboard={null} save={save} widget={widget} compact />}
    </div>
  )
}

function WidgetSettings({ slate, onClose }: SlateSettingsProps) {
  const shown = useSlateWidget(slate)
  return shown ? <WidgetEditor widget={shown.widget} save={shown.save} onClose={onClose} /> : null
}

function Picture({ slate }: SlateBodyProps) {
  const shown = useSlateWidget(slate)
  return shown ? <WidgetPicture widget={shown.widget} /> : null
}

registerSlateBody('widget', { tag: 'WIDGET', icon: <LayoutDashboard />, Body: Widget, Picture, Settings: WidgetSettings })
