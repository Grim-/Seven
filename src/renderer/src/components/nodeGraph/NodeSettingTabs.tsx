import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../lib/cn'
import { openMenu } from '../ui'
import { tabsThatFit } from './settingTabs'

export interface NodeSettingTabView {
  id: string
  label: string
  /** Highlighted during wire drag because at least one folded port in this tab accepts the wire. */
  compatible?: boolean
  /** Hovered directly as a wire-drop target. */
  dropHover?: boolean
}

const TAB = 'shrink-0 whitespace-nowrap border-b-2 px-0.5 py-1 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer'
/** Out of the line but still laid out, so its width can be measured. */
const UNSHOWN = 'invisible absolute left-0 top-0'
/** Between two tabs (`gap-2`). */
const GAP_PX = 8

const tabLook = (tab: Pick<NodeSettingTabView, 'compatible' | 'dropHover'>, active: boolean) =>
  tab.dropHover
    ? 'border-ok text-ok'
    : tab.compatible
      ? 'border-ok/65 text-ok'
      : active
        ? 'border-accent text-ink'
        : 'border-transparent text-dim hover:text-accent'

/**
 * Schema-driven setting tabs rendered directly on a node card, on one line; those that don't fit are in the menu of a
 * "+N" button at its end (the active one always shows):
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
  const line = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState<readonly number[] | null>(null)
  const activeAt = tabs.findIndex((t) => t.id === value)
  const labels = tabs.map((t) => t.label).join('|')
  useLayoutEffect(() => {
    const el = line.current
    if (!el) return
    const measure = () => {
      const widths = Array.from(el.children, (child) => (child as HTMLElement).offsetWidth)
      const more = widths.pop() ?? 0
      const next = tabsThatFit(widths, el.clientWidth, GAP_PX, more, activeAt)
      setFits((now) => (now?.join() === next.join() ? now : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)
    return () => observer.disconnect()
  }, [labels, activeAt])

  const hidden = fits ? tabs.filter((_, i) => !fits.includes(i)) : []
  return (
    <div ref={line} role="tablist" data-canvas-ui className="relative flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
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
            className={cn(TAB, tabLook(tab, active), hidden.includes(tab) && UNSHOWN)}
          >
            {tab.label}
          </button>
        )
      })}
      <button
        type="button"
        title={`More settings: ${hidden.map((t) => t.label).join(', ')}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) =>
          openMenu(
            e,
            'More settings',
            hidden.map((t) => ({ label: t.label, onSelect: () => onPick(t.id) }))
          )
        }
        className={cn(TAB, tabLook({ compatible: hidden.some((t) => t.compatible), dropHover: hidden.some((t) => t.dropHover) }, false), !hidden.length && UNSHOWN)}
      >
        +{hidden.length || tabs.length}
      </button>
    </div>
  )
}
