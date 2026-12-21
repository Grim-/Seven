import { Fragment, useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { cn } from '../../lib/cn'
import { isEditableKeyboardTarget } from '../../lib/commandHistory'
import { useViewPlace } from '../../lib/viewPlace'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import type { GraphSlateCorner, GraphSlateDock } from '../nodeGraph/GraphCanvasSlate'
import { Button, NamedIcon } from '../ui'
import {
  CanvasStoreContext,
  createCanvasStore,
  type CanvasEditorStore,
  type CreateCanvasStoreOptions
} from './store'
import type { CanvasCommandDef, CanvasHistory, CanvasToolDef } from './types'

export interface CanvasStudioSlateContext {
  id: string
  close: () => void
  openSlate: (slateId: string) => void
  toggleSlate: (slateId: string) => void
}

export type StudioButtonTone = 'accent' | 'cyan'

export interface StudioSlateButtonItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: string | number
  title?: string
  shortcut?: string
  active: boolean
  tone?: StudioButtonTone
  /** Optional category group name — adjacent items with different groups get a crisp vertical divider. */
  group?: string
  onClick: () => void
}

/**
 * Shared categorized `h-6` studio slate/toggle button row used by BOTH Map Studio and World Studio
 * (exact compact active-filled toolbar language from Map Studio, with automatic category dividers).
 */
export function StudioSlateButtonRow({
  items,
  className
}: {
  items: readonly StudioSlateButtonItem[]
  className?: string
}) {
  if (!items.length) return null
  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {items.map((item, idx) => {
        const prev = idx > 0 ? items[idx - 1] : null
        const needsDivider = Boolean(prev && item.group && prev.group && item.group !== prev.group)
        const activeTone =
          item.tone === 'cyan'
            ? 'border-tint-cyan bg-tint-cyan text-on-accent'
            : 'border-accent bg-accent text-on-accent'
        const idleHover =
          item.tone === 'cyan'
            ? 'hover:border-tint-cyan hover:text-ink'
            : 'hover:border-accent hover:text-ink'
        const tooltip =
          item.title ?? (item.shortcut ? `${item.label} (${item.shortcut.toUpperCase()})` : item.label)
        return (
          <Fragment key={item.id}>
            {needsDivider && <span aria-hidden className="mx-0.5 h-4 w-px bg-line/50" />}
            <button
              type="button"
              onClick={item.onClick}
              title={tooltip}
              className={cn(
                'inline-flex h-6 cursor-pointer items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel transition-colors',
                item.active ? activeTone : cn('border-line/55 tone-panel-90 text-dim', idleHover)
              )}
            >
              {item.icon && (
                <span className="flex h-3 w-3 shrink-0 items-center justify-center [&>svg]:h-3 [&>svg]:w-3">
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== 0 && item.badge !== '' && (
                <span className="font-data text-[9px] opacity-85">{item.badge}</span>
              )}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

export interface StudioToolRailItem {
  id: string
  label: string
  icon: string | ReactNode
  shortcut?: string
  description?: string
  mode?: 'modal' | 'stroke' | 'armed' | 'one-shot'
  group?: string
}

/**
 * Shared modular Canvas Tool Rail (`h-6` active-filled tool strip) used by BOTH Map Studio and World Studio.
 */
export function StudioToolRail({
  tools,
  activeToolId,
  onSelectTool,
  className
}: {
  tools: readonly StudioToolRailItem[]
  activeToolId: string
  onSelectTool: (toolId: string) => void
  className?: string
}) {
  if (!tools.length) return null
  return (
    <div className={cn('flex flex-wrap items-center gap-1 border border-line/60 tone-panel-90 p-0.5 shadow-panel', className)}>
      {tools.map((t, idx) => {
        const prev = idx > 0 ? tools[idx - 1] : null
        const needsDivider = Boolean(prev && t.group && prev.group && t.group !== prev.group)
        const active = activeToolId === t.id
        const titleText = [
          t.shortcut ? `${t.label} (${t.shortcut})` : t.label,
          t.mode === 'armed' ? 'Armed: left-click to place, right-click/Esc disarms' : t.description
        ]
          .filter(Boolean)
          .join(' — ')
        return (
          <Fragment key={t.id}>
            {needsDivider && <span aria-hidden className="mx-0.5 h-4 w-px bg-line/45" />}
            <button
              type="button"
              title={titleText}
              onClick={() => onSelectTool(t.id)}
              className={cn(
                'inline-flex h-6 cursor-pointer items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors',
                active ? 'border-accent bg-accent text-on-accent' : 'border-transparent text-dim hover:text-ink'
              )}
            >
              {typeof t.icon === 'string' ? (
                <NamedIcon name={t.icon} className="h-3 w-3 shrink-0" />
              ) : (
                <span className="flex h-3 w-3 shrink-0 items-center justify-center [&>svg]:h-3 [&>svg]:w-3">
                  {t.icon}
                </span>
              )}
              <span>{t.label}</span>
              {active && t.mode === 'armed' && (
                <span
                  className="ml-0.5 h-1.5 w-1.5 rounded-full bg-on-accent/90"
                  title="Armed — right-click or Esc to disarm"
                />
              )}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

export interface CanvasStudioSlateDef {
  /** Unique slate id within this studio. */
  id: string
  /** Label shown on the top-bar toggle button and default slate title. */
  label: string
  /** Optional custom title rendered inside the slate header. */
  title?: ReactNode
  /** Compact tab title when stacked with other slates. */
  shortTitle?: string
  /** Short category badge rendered inside the slate chrome (e.g. WORLD, MAP, INSPECTOR). */
  tag?: string
  /** Category group name for visual dividers in `StudioSlateButtonRow`. */
  group?: string
  /** Optional accent tone for the toggle button (`accent` or `cyan`). */
  tone?: StudioButtonTone
  /** Icon shown on the top-bar toggle button. */
  icon?: ReactNode
  /** Optional single-key hotkey to toggle this slate (guarded against text inputs). */
  shortcut?: string
  /** Optional live counter or status badge shown on the toggle button. */
  badge?: string | number
  /** Whether the slate starts open on first visit. */
  defaultOpen?: boolean
  /** Optional explicit persistence key override for `GraphCanvasSlate`. */
  storageKey?: string
  defaultDock?: GraphSlateDock
  defaultCorner?: GraphSlateCorner
  defaultWidth?: number
  defaultHeight?: number
  minWidth?: number
  padded?: boolean
  /** Hide this slate from both the top bar and viewport. */
  hidden?: boolean
  /** Optional trailing actions in the slate header. */
  actions?: ReactNode
  render: (ctx: CanvasStudioSlateContext) => ReactNode
}

export interface CanvasStudioSubView {
  id: string
  title: string
  backLabel?: string
  onClose: () => void
  render: () => ReactNode
}

export interface CanvasStudioProps {
  /** Unique studio identifier used to persist slate visibility & store state via `useViewPlace`. */
  studioId: string
  /** Optional externally owned canvas store; otherwise an isolated store is created per instance. */
  store?: CanvasEditorStore
  storeOptions?: Omit<CreateCanvasStoreOptions, 'editorId'>
  /** Optional tool definitions for single-key tool shortcuts (guarded against focused inputs). */
  tools?: readonly CanvasToolDef[]
  /** Optional command definitions (Delete, Duplicate, etc.). */
  commands?: readonly CanvasCommandDef[]
  /** Optional Undo/Redo command history (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`). */
  history?: CanvasHistory
  /** Left side of the top studio bar (back link, title, document switcher, save indicator). */
  headerLeft?: ReactNode
  /** Center of the top studio bar (map switcher, tool rail, or contextual controls). */
  headerCenter?: ReactNode
  /** Right side of the top studio bar (studio actions such as Play, Open Almanac, Export). */
  headerRight?: ReactNode
  /** Hide the built-in top bar when the host renders its own chrome. */
  hideTopBar?: boolean
  /** Declarative dockable/floating `GraphCanvasSlate` windows managed over the live canvas. */
  slates?: readonly CanvasStudioSlateDef[]
  /** Optional controlled open overrides for specific slate IDs. */
  controlledOpenSlates?: Record<string, boolean>
  /** Optional callback when a slate is opened or closed. */
  onToggleSlate?: (slateId: string, nextOpen: boolean) => void
  /** Optional bottom dock overlay (e.g. `BuildPaletteDock` / `AtlasBuildPalette`). */
  paletteDock?: ReactNode
  /** Optional full-canvas sub-view handoff (e.g. Storyboards / Logic Boards or Map Generator Graph). */
  subView?: CanvasStudioSubView | null
  /** Live full-viewport interactive canvas rendered behind all slates. */
  children: ReactNode
  className?: string
}

/**
 * Reusable `CanvasStudio` base for Seven's full-viewport Studios (Map Studio, World Studio, and future Studios).
 *
 * Sibling to `NodeGraphEditor`, built on top of `CanvasEditor`:
 * - Provides a single `CanvasStoreContext` + `GraphSlateStackProvider`
 * - Renders Map Studio's compact `h-6` categorized `StudioSlateButtonRow`
 * - Mounts declarative, single-job dockable/floating `GraphCanvasSlate` windows over a 100%-viewport canvas
 * - Supports an optional bottom `paletteDock` and full-canvas `subView` handoff
 * - Handles guarded Undo/Redo, tool, command, and slate hotkeys
 */
export function CanvasStudio({
  studioId,
  store: externalStore,
  storeOptions,
  tools,
  commands,
  history,
  headerLeft,
  headerCenter,
  headerRight,
  hideTopBar = false,
  slates = [],
  controlledOpenSlates,
  onToggleSlate,
  paletteDock,
  subView = null,
  children,
  className
}: CanvasStudioProps) {
  const internalStore = useMemo(
    () => externalStore ?? createCanvasStore({ editorId: studioId, ...storeOptions }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [externalStore, studioId]
  )

  const defaultOpenMap = useMemo(() => {
    const out: Record<string, boolean> = {}
    for (const s of slates) {
      if (s.defaultOpen) out[s.id] = true
    }
    return out
  }, [slates])

  const [savedOpen, setSavedOpen] = useViewPlace<Record<string, boolean>>(
    `canvasStudio.${studioId}.slates`,
    defaultOpenMap
  )

  const visibleSlates = useMemo(() => slates.filter((s) => !s.hidden), [slates])

  const isSlateOpen = useCallback(
    (slateId: string): boolean => {
      if (controlledOpenSlates && slateId in controlledOpenSlates) {
        return Boolean(controlledOpenSlates[slateId])
      }
      if (savedOpen && slateId in savedOpen) return Boolean(savedOpen[slateId])
      return Boolean(defaultOpenMap[slateId])
    },
    [controlledOpenSlates, savedOpen, defaultOpenMap]
  )

  const setSlateOpen = useCallback(
    (slateId: string, next: boolean) => {
      setSavedOpen({ ...(savedOpen ?? defaultOpenMap), [slateId]: next })
      onToggleSlate?.(slateId, next)
    },
    [savedOpen, setSavedOpen, defaultOpenMap, onToggleSlate]
  )

  const toggleSlate = useCallback(
    (slateId: string) => {
      setSlateOpen(slateId, !isSlateOpen(slateId))
    },
    [isSlateOpen, setSlateOpen]
  )

  const openSlate = useCallback(
    (slateId: string) => {
      setSlateOpen(slateId, true)
    },
    [setSlateOpen]
  )

  useEffect(() => {
    if (subView) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      const keyLower = e.key.toLowerCase()

      if ((e.ctrlKey || e.metaKey) && keyLower === 'z') {
        if (e.shiftKey) {
          if (history?.canRedo) {
            e.preventDefault()
            history.redo()
          }
        } else if (history?.canUndo) {
          e.preventDefault()
          history.undo()
        }
        return
      }

      if ((e.ctrlKey || e.metaKey) && keyLower === 'y' && history?.canRedo) {
        e.preventDefault()
        history.redo()
        return
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (tools?.length) {
          const matchedTool = tools.find((t) => t.shortcut?.toLowerCase() === keyLower)
          if (matchedTool) {
            e.preventDefault()
            internalStore.getState().enterTool(matchedTool.id)
            return
          }
        }
        if (visibleSlates.length) {
          const matchedSlate = visibleSlates.find((s) => s.shortcut?.toLowerCase() === keyLower)
          if (matchedSlate) {
            e.preventDefault()
            toggleSlate(matchedSlate.id)
            return
          }
        }
      }

      if (commands?.length) {
        for (const cmd of commands) {
          if (!cmd.shortcut) continue
          if (cmd.shortcut.toLowerCase() === keyLower && (!cmd.when || cmd.when())) {
            e.preventDefault()
            cmd.run()
            return
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [internalStore, tools, commands, history, visibleSlates, toggleSlate, subView])

  const slateButtonItems = useMemo<StudioSlateButtonItem[]>(
    () =>
      visibleSlates.map((slate) => ({
        id: slate.id,
        label: slate.label,
        icon: slate.icon,
        badge: slate.badge,
        shortcut: slate.shortcut,
        tone: slate.tone,
        group: slate.group,
        active: isSlateOpen(slate.id),
        onClick: () => toggleSlate(slate.id)
      })),
    [visibleSlates, isSlateOpen, toggleSlate]
  )

  return (
    <CanvasStoreContext.Provider value={internalStore}>
      <GraphSlateStackProvider>
        <div className={cn('relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg', className)}>
          {subView ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/50 tone-sidebar-80 px-3 py-1.5">
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={subView.onClose}>
                    {subView.backLabel ?? 'Back to Canvas'}
                  </Button>
                  <span className="font-ui text-xs font-semibold text-ink">{subView.title}</span>
                </div>
                {headerRight}
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{subView.render()}</div>
            </div>
          ) : (
            <>
              {!hideTopBar && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/50 tone-sidebar-80 px-3 py-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {headerLeft}
                    {headerCenter}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {slateButtonItems.length > 0 && (
                      <StudioSlateButtonRow
                        items={slateButtonItems}
                        className={headerRight ? 'border-r border-line/40 pr-2' : undefined}
                      />
                    )}
                    {headerRight}
                  </div>
                </div>
              )}

              {/* FULL-VIEWPORT INTERACTIVE CANVAS + FLOATING/DOCKABLE SLATES */}
              <div className="relative flex min-h-0 flex-1 overflow-hidden">
                <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>

                {paletteDock}

                {visibleSlates.map((slate) => {
                  const open = isSlateOpen(slate.id)
                  const ctx: CanvasStudioSlateContext = {
                    id: slate.id,
                    close: () => setSlateOpen(slate.id, false),
                    openSlate,
                    toggleSlate
                  }
                  return (
                    <GraphCanvasSlate
                      key={slate.id}
                      open={open}
                      title={slate.title ?? slate.label}
                      shortTitle={slate.shortTitle ?? slate.label}
                      tag={slate.tag ?? 'STUDIO'}
                      storageKey={slate.storageKey ?? `canvasStudio.${studioId}.slate.${slate.id}`}
                      defaultDock={slate.defaultDock ?? 'right'}
                      defaultCorner={slate.defaultCorner}
                      defaultWidth={slate.defaultWidth ?? 460}
                      defaultHeight={slate.defaultHeight ?? 580}
                      minWidth={slate.minWidth}
                      padded={slate.padded ?? false}
                      actions={slate.actions}
                      onClose={() => setSlateOpen(slate.id, false)}
                    >
                      {open ? slate.render(ctx) : null}
                    </GraphCanvasSlate>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </GraphSlateStackProvider>
    </CanvasStoreContext.Provider>
  )
}
