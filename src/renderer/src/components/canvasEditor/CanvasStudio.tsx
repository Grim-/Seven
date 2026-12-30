import { Fragment, useCallback, useMemo, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { ANY_STATE, keybindLabel, undoKeys, useKeyActions, type KeyAction } from '../../store/keybinds'
import { commandKeys } from './commandKeys'
import { useViewPlace } from '../../lib/viewPlace'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import type { GraphSlateCorner, GraphSlateDock } from '../nodeGraph/GraphCanvasSlate'
import { Button, Popover } from '../ui'
import {
  CanvasStoreContext,
  createCanvasStore,
  type CanvasEditorStore,
  type CreateCanvasStoreOptions
} from './store'
import type { CanvasCommandDef, CanvasHistory } from './types'

export interface CanvasStudioSlateContext {
  id: string
  close: () => void
  openSlate: (slateId: string) => void
  toggleSlate: (slateId: string) => void
}

export type StudioButtonTone = 'accent' | 'cyan'

export interface StudioSlateMenuGroup {
  id: string
  label: string
  icon?: ReactNode
  /** Clear tooltip telling the user exactly which panels live inside this dropdown. */
  title?: string
  tone?: StudioButtonTone
}

export interface StudioSlateButtonItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: string | number
  title?: string
  /** The key it is bound to now, shown in its tooltip. */
  shortcut?: string
  active: boolean
  tone?: StudioButtonTone
  /** Optional category group name — adjacent items with different groups get a crisp vertical divider. */
  group?: string
  /** Optional dropdown group — items sharing `menuGroup.id` collapse into one labeled dropdown button. */
  menuGroup?: StudioSlateMenuGroup
  onClick: () => void
}

/** The frame every group of a studio's floating top bar sits in (tool rail, history, slate buttons). */
export const STUDIO_BAR_FRAME = 'flex items-center border border-line/60 tone-panel-90 p-0.5 shadow-panel'

/** A button label inside a studio's floating top bar: hidden, leaving the icon, while the bar is too crowded for one row. */
export const STUDIO_BAR_LABEL = 'group-data-[compact]/studiobar:hidden'

type ButtonEntry =
  | { kind: 'item'; group?: string; item: StudioSlateButtonItem }
  | { kind: 'menu'; group?: string; menu: StudioSlateMenuGroup; items: StudioSlateButtonItem[] }

/**
 * Shared categorized `h-6` studio slate/toggle button row used by BOTH Map Studio and World Studio
 * (exact compact active-filled toolbar language from Map Studio, with automatic category dividers
 * and optional grouped dropdown buttons via `menuGroup`).
 */
export function StudioSlateButtonRow({
  items,
  className
}: {
  items: readonly StudioSlateButtonItem[]
  className?: string
}) {
  if (!items.length) return null

  const entries: ButtonEntry[] = []
  const menuById = new Map<string, Extract<ButtonEntry, { kind: 'menu' }>>()
  for (const item of items) {
    if (!item.menuGroup) {
      entries.push({ kind: 'item', group: item.group, item })
      continue
    }
    const existing = menuById.get(item.menuGroup.id)
    if (existing) {
      existing.items.push(item)
    } else {
      const entry: Extract<ButtonEntry, { kind: 'menu' }> = {
        kind: 'menu',
        group: item.group,
        menu: item.menuGroup,
        items: [item]
      }
      menuById.set(item.menuGroup.id, entry)
      entries.push(entry)
    }
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-1', className)}>
      {entries.map((entry, idx) => {
        const prev = idx > 0 ? entries[idx - 1] : null
        const needsDivider = Boolean(prev && entry.group && prev.group && entry.group !== prev.group)

        if (entry.kind === 'menu') {
          const { menu, items: grouped } = entry
          const openCount = grouped.filter((i) => i.active).length
          const anyOpen = openCount > 0
          const activeTone =
            menu.tone === 'cyan'
              ? 'border-tint-cyan bg-tint-cyan text-on-accent'
              : 'border-accent bg-accent text-on-accent'
          const idleHover =
            menu.tone === 'cyan'
              ? 'hover:border-tint-cyan hover:text-ink'
              : 'hover:border-accent hover:text-ink'
          const listNames = grouped.map((i) => i.label).join(', ')
          const tooltip = menu.title ?? `Grouped panels: ${listNames}`
          return (
            <Fragment key={`menu:${menu.id}`}>
              {needsDivider && <span aria-hidden className="mx-0.5 h-4 w-px bg-line/50" />}
              <Popover
                align="end"
                side="bottom"
                className="w-56 p-1.5"
                title={tooltip}
                trigger={
                  <span
                    className={cn(
                      'inline-flex h-6 cursor-pointer items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel transition-colors',
                      anyOpen ? activeTone : cn('border-line/55 tone-panel-90 text-dim', idleHover)
                    )}
                  >
                    {menu.icon && (
                      <span className="flex h-3 w-3 shrink-0 items-center justify-center [&>svg]:h-3 [&>svg]:w-3">
                        {menu.icon}
                      </span>
                    )}
                    <span className={cn(menu.icon && STUDIO_BAR_LABEL)}>{menu.label}</span>
                    {anyOpen && <span className="font-data text-[9px] opacity-90">{openCount}</span>}
                    <ChevronDown className="h-3 w-3 opacity-75" />
                  </span>
                }
              >
                {(close) => (
                  <div className="flex flex-col gap-1 font-ui select-none">
                    <div className="flex items-center justify-between border-b border-line/40 px-1.5 pb-1">
                      <span className="font-label text-[9.5px] font-bold caps-10 text-dim">{menu.label}</span>
                      <span className="font-data text-[9px] text-faint">{grouped.length} panels</span>
                    </div>
                    {grouped.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        title={sub.title ?? (sub.shortcut ? `${sub.label} (${sub.shortcut})` : sub.label)}
                        onClick={() => {
                          sub.onClick()
                          close()
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2 border px-2 py-1.5 text-left text-[11px] font-semibold transition-colors',
                          sub.active
                            ? 'border-accent/60 bg-accent/15 text-accent'
                            : 'border-transparent tone-well-50 text-ink hover:border-line/60 hover:text-accent'
                        )}
                      >
                        {sub.icon && (
                          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5">
                            {sub.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate">{sub.label}</span>
                        {sub.badge !== undefined && sub.badge !== 0 && sub.badge !== '' && (
                          <span className="font-data text-[9.5px] text-dim">{sub.badge}</span>
                        )}
                        {sub.active && <Check className="h-3 w-3 shrink-0 text-accent" />}
                      </button>
                    ))}
                  </div>
                )}
              </Popover>
            </Fragment>
          )
        }

        const { item } = entry
        const activeTone =
          item.tone === 'cyan'
            ? 'border-tint-cyan bg-tint-cyan text-on-accent'
            : 'border-accent bg-accent text-on-accent'
        const idleHover =
          item.tone === 'cyan'
            ? 'hover:border-tint-cyan hover:text-ink'
            : 'hover:border-accent hover:text-ink'
        const tooltip =
          item.title ?? (item.shortcut ? `${item.label} (${item.shortcut})` : item.label)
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
              <span className={cn(item.icon && STUDIO_BAR_LABEL)}>{item.label}</span>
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
  /** Optional dropdown group — slates sharing `menuGroup.id` collapse into one labeled dropdown button. */
  menuGroup?: StudioSlateMenuGroup
  /** Optional accent tone for the toggle button (`accent` or `cyan`). */
  tone?: StudioButtonTone
  /** Icon shown on the top-bar toggle button. */
  icon?: ReactNode
  /** A registered keybind id that toggles this slate (`registerKeybinds`). */
  keybind?: string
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
  /** Optional command definitions (Delete, Duplicate, etc.). */
  commands?: readonly CanvasCommandDef[]
  /** Optional Undo/Redo command history (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`). */
  history?: CanvasHistory
  /** More keys working while the studio is shown (a tool controller's `keys`). */
  keys?: readonly KeyAction[]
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
  commands,
  history,
  keys,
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

  const slateKeys = useMemo<KeyAction[]>(
    () => visibleSlates.flatMap((s) => (s.keybind ? [{ id: s.keybind, state: ANY_STATE, run: () => toggleSlate(s.id) }] : [])),
    [visibleSlates, toggleSlate]
  )
  useKeyActions([...undoKeys(history), ...commandKeys(commands), ...slateKeys, ...(keys ?? [])], [], !subView)

  const slateButtonItems = useMemo<StudioSlateButtonItem[]>(
    () =>
      visibleSlates.map((slate) => ({
        id: slate.id,
        label: slate.label,
        icon: slate.icon,
        badge: slate.badge,
        shortcut: slate.keybind ? keybindLabel(slate.keybind) : undefined,
        tone: slate.tone,
        group: slate.group,
        menuGroup: slate.menuGroup,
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
