import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react'
import { errorText } from '../../lib/format'
import { noteFailure } from '../../store/problems'

export interface ErrorBoundaryProps {
  /** Human-readable label for where the error occurred (e.g. slate title or view name). */
  label?: string
  /** Scope passed to `noteFailure` (e.g. `'tabletop'`, `'slate'`, `'app'`). */
  scope?: string
  /** Changing this key automatically resets a tripped boundary. */
  resetKey?: string | number | null
  /** Optional removal action (e.g. remove broken/missing slate from board). */
  onRemove?: () => void
  removeLabel?: string
  /** A small inline mark instead of the panel (a control inside a node row or a form); click it to retry. */
  compact?: boolean
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Isolated React ErrorBoundary so a missing/corrupted Slate, Widget, or Entry
 * never crashes the Tabletop or the rest of Seven.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const scope = this.props.scope ?? 'ui'
    const label = this.props.label ? `Could not render ${this.props.label}` : 'Could not render panel'
    noteFailure(scope, label)(error)
    if (info.componentStack) {
      // Captured in state/problem log; keep renderer alive cleanly.
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    const msg = errorText(this.state.error)
    if (this.props.compact) {
      return (
        <button
          type="button"
          title={`${this.props.label ? `${this.props.label}: ` : ''}${msg} (click to retry)`}
          onClick={() => this.setState({ error: null })}
          className="inline-flex h-5 items-center gap-1 border border-alert/55 bg-alert/12 px-1.5 font-ui text-[10px] font-semibold text-alert cursor-pointer"
        >
          <AlertTriangle className="h-3 w-3" />
          Error
        </button>
      )
    }
    return (
      <div className="flex h-full min-h-[96px] w-full flex-col items-center justify-center gap-2 border border-alert/40 tone-well-80 p-4 text-center">
        <AlertTriangle className="h-5 w-5 text-alert" />
        <div className="font-display text-[12.5px] font-bold text-ink">
          {this.props.label ? `${this.props.label} unavailable` : 'Could not display this item'}
        </div>
        <p className="max-w-xs break-words font-ui text-[11px] text-dim">{msg}</p>
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="inline-flex h-6 items-center gap-1 border border-line/60 tone-panel-80 px-2 font-ui text-[10.5px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
          {this.props.onRemove && (
            <button
              type="button"
              onClick={this.props.onRemove}
              className="inline-flex h-6 items-center gap-1 border border-alert/55 bg-alert/12 px-2 font-ui text-[10.5px] font-semibold text-alert hover:bg-alert hover:text-on-accent cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              {this.props.removeLabel ?? 'Remove from board'}
            </button>
          )}
        </div>
      </div>
    )
  }
}
