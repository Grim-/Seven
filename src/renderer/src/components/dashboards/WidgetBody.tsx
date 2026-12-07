import type { Dashboard, Widget } from '@shared/types'
import { widgetUi } from '../../registries/widgets'
import { EmptyState, ErrorBoundary } from '../ui'

export function WidgetBody({
  dashboard,
  widget,
  compact = false,
  onRemove
}: {
  dashboard: Dashboard
  widget: Widget
  compact?: boolean
  onRemove?: () => void
}) {
  if (!widget?.source || typeof widget.source.kind !== 'string') {
    return (
      <EmptyState title="Missing widget">
        This slate&apos;s source data is missing or invalid.
      </EmptyState>
    )
  }
  const { Body } = widgetUi(widget.source)
  return (
    <ErrorBoundary
      scope="tabletop"
      label={widget.title || widget.source.kind}
      resetKey={`${widget.id}:${widget.view}:${JSON.stringify(widget.source)}`}
      onRemove={onRemove}
    >
      <Body dashboard={dashboard} widget={widget} compact={compact} />
    </ErrorBoundary>
  )
}
