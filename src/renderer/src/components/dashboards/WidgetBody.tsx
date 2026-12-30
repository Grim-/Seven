import type { Dashboard } from '@shared/types'
import { widgetUi, type WidgetOnShow, type WidgetSave } from '../../registries/widgets'
import { EmptyState, ErrorBoundary } from '../ui'
import { saveOnBoard } from './saveOnBoard'

/** Where a widget is held: on a dashboard, or on its own with a way to save it. */
type WidgetHolder = { dashboard: Dashboard; save?: undefined } | { dashboard: null; save: WidgetSave }

export function WidgetBody({
  widget,
  compact = false,
  onRemove,
  ...holder
}: {
  widget: WidgetOnShow
  compact?: boolean
  onRemove?: () => void
} & WidgetHolder) {
  if (!widget?.source || typeof widget.source.kind !== 'string') {
    return (
      <EmptyState title="Missing widget">
        This slate&apos;s source data is missing or invalid.
      </EmptyState>
    )
  }
  const { Body } = widgetUi(widget.source)
  const save = holder.dashboard ? saveOnBoard(holder.dashboard.id, widget.id) : holder.save
  return (
    <ErrorBoundary
      scope="tabletop"
      label={widget.title || widget.source.kind}
      resetKey={`${widget.id}:${widget.view}:${JSON.stringify(widget.source)}`}
      onRemove={onRemove}
    >
      <Body dashboard={holder.dashboard} widget={widget} compact={compact} save={save} />
    </ErrorBoundary>
  )
}
