import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { cn } from '../../lib/cn'
import { isEditableKeyboardTarget } from '../../lib/commandHistory'
import { useViewPlace } from '../../lib/viewPlace'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import type { GraphSlateCorner, GraphSlateDock } from '../nodeGraph/GraphCanvasSlate'
import { Button } from '../ui'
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

export interface CanvasStudioSlateDef {
  /** Unique slate id within this studio. */
  id: string
  /** Label shown on the top-bar toggle chip and default slate title. */
  label: string
  /** Optional custom title rendered inside the slate header. */
  title?: ReactNode
  /** Compact tab title when stacked with other slates. */
  shortTitle?: string
  /** Short category badge rendered inside the slate chrome (e.g. WORLD, MAP, INSPECTOR). */
  tag?: string
  /** Icon shown on the top-bar toggle chip. */
  icon?: ReactNode
  /** Optional single-key hotkey to toggle this slate (guarded against text inputs). */
  shortcut?: string
  /** Optional live counter or status badge shown on the toggle chip. */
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
 * - Provides an isolated `CanvasStoreContext` + `GraphSlateStackProvider`
 * - Renders a consistent top studio bar with auto-generated Slate Toggle Chips
 * - Mounts declarative, dockable/floating `GraphCanvasSlate` windows over a 100%-viewport canvas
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
                    {visibleSlates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 border-r border-line/40 pr-2">
                        {visibleSlates.map((slate) => {
                          const open = isSlateOpen(slate.id)
                          return (
                            <button
                              key={slate.id}
                              type="button"
                              onClick={() => toggleSlate(slate.id)}
                              title={
                                slate.shortcut
                                  ? `${slate.label} (${slate.shortcut.toUpperCase()})`
                                  : slate.label
                              }
                              className={cn(
                                'inline-flex h-7 cursor-pointer items-center gap-1.5 border px-2 font-ui text-[11px] transition-colors',
                                open
                                  ? 'border-accent/65 bg-accent/15 text-ink'
                                  : 'border-line/45 tone-well-50 text-dim hover:border-accent/50 hover:text-ink'
                              )}
                            >
                              {slate.icon && (
                                <span className="flex h-3.5 w-3.5 items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5">
                                  {slate.icon}
                                </span>
                              )}
                              <span>{slate.label}</span>
                              {slate.badge !== undefined && slate.badge !== 0 && slate.badge !== '' && (
                                <span className="font-data text-[10px] text-accent">{slate.badge}</span>
                              )}
                            </button>
                          )
                        })}
                      </div>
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
