import { cn } from '../../lib/cn'

export interface NodeSettingTabView {
  id: string
  label: string
  /** Highlighted during wire drag because at least one folded port in this tab accepts the wire. */
  compatible?: boolean
  /** Hovered directly as a wire-drop target. */
  dropHover?: boolean
}

/**
 * Schema-driven setting tabs rendered directly on a node card:
 * - Active tab is underlined (`border-accent text-ink`); clicking the active tab folds the unwired tab body shut.
 * - While dragging a wire, tabs containing compatible inputs highlight (`text-ok`) and accept wire drops.
 */
export function NodeSettingTabs({
  tabs,
  value,
  onPick,
  onToggleActive
}: {
  tabs: readonly NodeSettingTabView[]
  value?: string
  onPick: (id: string) => void
  onToggleActive?: () => void
}) {
  return (
    <div role="tablist" data-canvas-ui className="flex min-w-0 items-center gap-2 overflow-hidden">
      {tabs.map((tab) => {
        const active = tab.id === value
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={active ? `Fold "${tab.label}" settings` : `Show "${tab.label}" settings`}
            onPointerDown={(e) => {
              e.stopPropagation()
              if (active && onToggleActive) onToggleActive()
              else onPick(tab.id)
            }}
            className={cn(
              'shrink-0 border-b-2 px-0.5 py-1 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
              tab.dropHover
                ? 'border-ok text-ok'
                : tab.compatible
                  ? 'border-ok/65 text-ok'
                  : active
                    ? 'border-accent text-ink'
                    : 'border-transparent text-dim hover:text-accent'
            )}
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}
