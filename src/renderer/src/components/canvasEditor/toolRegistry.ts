import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ExtensionRegistry } from '@shared/extensions/registry'
import { sameTree } from '@shared/sameValue'
import { useExtensions } from '../../lib/useExtensions'
import { peekViewPlace, setViewPlace, useViewPlace } from '../../lib/viewPlace'
import { ANY_STATE, keybindLabel, keySpec, registerKeybindGroup, registerKeybinds, type KeyAction } from '../../store/keybinds'

/**
 * Standard Canvas Tool activation / lifecycle modes across all Seven editors:
 * - `modal`: Persistent mode (Select, Pan) — stays active until user picks another tool.
 * - `one-shot`: Fire-and-forget — executes on a single click (or toolbar trigger) and returns to the previous tool unless Shift is held.
 * - `armed`: Sticky placement — the tool holds what it places (a prop, a generated map) at the cursor; every left-click places another.
 *   Right-click lets go of what it holds and the tool stays; it is left only by picking another tool, its button or key again, or Esc.
 * - `stroke`: Continuous drag — pointerdown starts 1 Undo step, pointermove flushes rAF-batched deltas, pointerup commits.
 *   Right-click drops a stroke in progress, else lets go of what the tool holds (a brush's terrain); the tool stays.
 */
export type ToolActivationMode = 'modal' | 'one-shot' | 'armed' | 'stroke'

export type CanvasToolDomain = 'map-blueprint' | 'world-atlas' | 'vfx' | 'node-graph' | (string & {})

/** What a tool's parts are given: the editor's context, the tool's own options, and a way to change them. */
/** An action that gives a tool what it needs (a layer to paint on, a tileset). */
export interface ToolFix {
  label: string
  run(): void
}

export interface ToolProps<Ctx, Opts> {
  ctx: Ctx
  opts: Opts
  setOpts: (patch: Partial<Opts>) => void
}

/** A set of related tools shown as one toolbar button (each family is defined once and named by its tools). */
export interface ToolFamily {
  id: string
  label: string
}

/** A key of a tool: picks the tool with options from anywhere, or, `whileActive`, works only while it is the active tool. */
export interface ToolKey<Opts, Ctx = unknown> {
  /** Its keybind id within the tool (rebindable in Settings → Keybinds as `tool.<tool>.<id>`). */
  id: string
  /** Its default key, named as people write it (`F`, `Enter`, `Backspace`). */
  key: string
  label: string
  /** The options the key sets, or how it changes the current ones. */
  opts?: Partial<Opts> | ((opts: Opts) => Partial<Opts>)
  /** Does something with the tool instead of setting options (finishing a shape, merging). */
  run?: (props: ToolProps<Ctx, Opts>) => void
  /** Only while the tool is active (its own key state), leaving the key free for other tools' states. */
  whileActive?: boolean
  /** While the tool is active it takes the key from a key of the any state, declared so it is not a clash. */
  overridesAny?: boolean
}

/** The key state a tool being active puts its editor in (`useKeyActions`); only one tool state is on at a time. */
export const toolKeyState = (toolId: string) => `tool:${toolId}`

/**
 * A Canvas Tool. Every tool is its own class extending this one (or an editor's base class built on it), in its own
 * file, registered with `registerCanvasTool(new MyTool())`. The tool owns what it does: its options, its keys, its
 * live layer on the canvas and its controls. Editors run whichever tool is active and never name one.
 */
/**
 * How a tool's options Slate first opens: its tag, its width and the corner of the canvas it floats in (it is as tall
 * as its options); tools sharing a `storage` share one Slate's place and size.
 */
export interface ToolSlate {
  tag: string
  storage: string
  width: number
  /** The narrowest it goes, for options that need the room (a `LibrarySplit`). */
  minWidth?: number
  corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
}

export abstract class CanvasTool<Ctx = unknown, Opts extends object = Record<string, never>> {
  abstract readonly id: string
  abstract readonly domain: CanvasToolDomain
  abstract readonly label: string
  abstract readonly icon: string
  abstract readonly group: string
  abstract readonly mode: ToolActivationMode
  readonly shortcut?: string
  readonly description?: string
  readonly order: number = 100
  /** Tools of one family share one toolbar button that opens a picture grid of them. */
  readonly family?: ToolFamily
  /** A small drawing of what the tool does, shown in its family's grid. */
  readonly picture?: ReactNode
  /** Its options live in a dockable Slate of their own while it is active (instead of the flyout at its button). */
  readonly optionsSlate: ToolSlate | null = null
  /** Tools with the same key share one set of options (Paint and Erase share their brush). */
  get optionsKey(): string {
    return this.id
  }
  /** Extra keys that pick this tool with some options set. */
  readonly keys: readonly ToolKey<Opts, Ctx>[] = []

  /** The tool's options when first used in an editor. */
  abstract defaultOptions(ctx: Ctx): Opts

  /** The options remembered when the editor closes, wherever the tool is used next (a brush's size and shape). */
  readonly keeps: readonly (keyof Opts)[] = []
  /** The options remembered only for the place worked on, being of that place (the terrain picked from a map's tilesets). */
  readonly keepsHere: readonly (keyof Opts)[] = []

  /**
   * What to change for the options to fit what there is now: what they hold that is gone (a deleted prop, a removed
   * tileset) left out; null when they fit. Asked whenever they are read and never stored, so a thing that is only still
   * loading, or comes back, is held again.
   */
  fitted(_ctx: Ctx, _opts: Opts): Partial<Opts> | null {
    return null
  }

  /** The tool's live layer over the canvas while it is active (its pointer handling and previews). */
  canvas(_props: ToolProps<Ctx, Opts>): ReactNode {
    return null
  }

  /** The tool's controls, in the flyout hanging from its button while it is active; `close` hides the flyout. */
  options(_props: ToolProps<Ctx, Opts>, _close: () => void): ReactNode {
    return null
  }

  /** A short line saying what the tool is doing (shown atop its flyout). */
  status(_props: ToolProps<Ctx, Opts>): ReactNode {
    return null
  }

  /** The option holding what the tool places or paints with (a prop, a terrain); empty (null) when it holds nothing. */
  readonly holds?: keyof Opts

  /**
   * Right-click on the canvas: what the tool lets go of, as a change to its options; null when it holds nothing.
   * By default it empties the option the tool `holds`; null leaves the tool.
   */
  letGo({ opts }: ToolProps<Ctx, Opts>): Partial<Opts> | null {
    const key = this.holds
    if (key === undefined || opts[key] === null) return null
    return { [key]: null } as Partial<Opts>
  }

  /** What the user must know before the tool can do its job (marked on its button, and said on the canvas while it is active), or null. */
  notice(_props: ToolProps<Ctx, Opts>): string | null {
    return null
  }

  /** The action that clears the tool's notice (add what it needs), or null when there is none. */
  fix(_props: ToolProps<Ctx, Opts>): ToolFix | null {
    return null
  }

  /**
   * For a tool that does its whole job the moment it is picked (starts a flow such as naming a new region) instead
   * of staying active: picking it returns the editor to its fallback tool and runs this.
   */
  run?(props: ToolProps<Ctx, Opts>): void

  onArm?(props: ToolProps<Ctx, Opts>): void
  onDisarm?(ctx: Ctx): void
}

export interface CanvasToolControllerOptions<T> {
  /** The tool the editor returns to when a tool is left (normally Select). */
  fallbackToolId?: string
  /** Whether the tools' keys are in the editor's key map (off while a dialog, review or other mode owns the keyboard). */
  keysEnabled?: boolean
  /** Pressing the key of the active tool again leaves it. */
  keyAgainLeaves?: boolean
  /** Called whenever a tool is picked, before it becomes active. */
  onPick?: (tool: T) => void
  /** What is being edited (a map), which each tool's `keepsHere` options are remembered for. */
  place?: string
}

/** Tools' options by their `optionsKey`. */
type OptionsByKey = Record<string, object>

const NO_OPTIONS: OptionsByKey = {}
/** Where the options tools keep everywhere are remembered, and those they keep for one place. */
const KEPT_OPTIONS = 'tools'
const keptOptionsAt = (place: string) => `${KEPT_OPTIONS}.${place}`

/** Only `keys` of some options. */
const optionsIn = (opts: object | undefined, keys: readonly PropertyKey[]): object =>
  Object.fromEntries(Object.entries(opts ?? {}).filter(([key]) => keys.includes(key)))

export type AnyCanvasTool = CanvasTool<any, any>

/** One registry per domain: an editor's own tools, or tools shared by several editors (Map and World Studio share the map tools). */
const registries = new Map<CanvasToolDomain, ExtensionRegistry<AnyCanvasTool>>()

export function canvasToolRegistryFor(domain: CanvasToolDomain): ExtensionRegistry<AnyCanvasTool> {
  let registry = registries.get(domain)
  if (!registry) {
    registry = new ExtensionRegistry<AnyCanvasTool>(`canvasTools:${domain}`)
    registries.set(domain, registry)
  }
  return registry
}

registerKeybindGroup({ id: 'canvas-tools', title: 'Map and world tools', order: 70 })

/** The keybind id of a tool's shortcut, and of one of its other keys. */
export const toolKeybindId = (toolId: string, keyId?: string) => (keyId ? `tool.${toolId}.${keyId}` : `tool.${toolId}`)

/** The key a tool's shortcut is bound to now (the user's binding, else its default), for tooltips; undefined when it has none. */
export function toolKeyLabel(tool: { id: string; shortcut?: string }): string | undefined {
  return tool.shortcut ? keybindLabel(toolKeybindId(tool.id)) : undefined
}

export function registerCanvasTool(tool: AnyCanvasTool, ownerId?: string | null): () => void {
  registerKeybinds([
    ...(tool.shortcut ? [{ id: toolKeybindId(tool.id), group: 'canvas-tools', label: tool.label, hint: tool.description ?? tool.label, defaultSpec: keySpec(tool.shortcut) }] : []),
    ...tool.keys.map((k: ToolKey<any, any>) => ({ id: toolKeybindId(tool.id, k.id), group: 'canvas-tools', label: `${tool.label}: ${k.label}`, hint: k.whileActive ? `While ${tool.label} is on.` : `Picks ${tool.label}.`, defaultSpec: keySpec(k.key) }))
  ])
  return canvasToolRegistryFor(tool.domain).register(tool, ownerId ?? null)
}

/** Removes every tool a runtime extension registered, in every editor. */
export function unregisterCanvasToolsByOwner(ownerId: string): number {
  let removed = 0
  for (const registry of registries.values()) removed += registry.unregisterByOwner(ownerId)
  return removed
}

/**
 * The tools of an editor: those of every domain it lists (its own, and the shared ones it takes part in), in order.
 * An editor's domains never change while it is open.
 */
export function useCanvasTools<T extends AnyCanvasTool = AnyCanvasTool>(domains: readonly CanvasToolDomain[]): readonly T[] {
  const lists = domains.map((domain) => useExtensions(canvasToolRegistryFor(domain)))
  return useMemo(() => (lists.flat() as T[]).sort((a, b) => a.order - b.order), lists) // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Runs the tools of one editor: which is active, each tool's options, its keys and its lifecycle. The fallback tool
 * (normally Select) is what the editor returns to when a tool is cancelled.
 */
export function useCanvasToolController<Ctx, T extends CanvasTool<Ctx, any> = CanvasTool<Ctx, any>>(
  domains: readonly CanvasToolDomain[],
  ctx: Ctx,
  { fallbackToolId = 'select', keysEnabled = true, keyAgainLeaves = false, onPick, place, initialToolId }: CanvasToolControllerOptions<T> & {
    /** The tool active when the editor opens. */
    initialToolId?: string
  } = {}
) {
  const tools = useCanvasTools<T>(domains)
  const [activeToolId, setActiveToolId] = useState<string>(initialToolId ?? fallbackToolId)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  // Each option is held in one place: those a tool keeps where they are remembered, the passing ones here.
  const [passing, setPassing] = useState<OptionsByKey>(NO_OPTIONS)
  const [kept] = useViewPlace(KEPT_OPTIONS, NO_OPTIONS)
  const [keptHere] = useViewPlace(keptOptionsAt(place ?? ''), NO_OPTIONS)
  const previousToolRef = useRef<string>(fallbackToolId)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const activeTool = useMemo(
    () => tools.find((t) => t.id === activeToolId) ?? tools.find((t) => t.id === fallbackToolId) ?? tools[0] ?? null,
    [tools, activeToolId, fallbackToolId]
  )
  const activeIdRef = useRef(activeToolId)
  activeIdRef.current = activeTool?.id ?? fallbackToolId

  /** Each tool's first options, made once, so a tool not set yet is given the same ones each time. */
  const firstOptions = useRef<Record<string, object>>({})
  const firstOptionsOf = useCallback((tool: T): object => (firstOptions.current[tool.optionsKey] ??= tool.defaultOptions(ctxRef.current)), [])

  /** Each tool's options as last read, so they stay the same object until something in them changes. */
  const lastRead = useRef(new Map<string, { from: readonly (object | undefined)[]; held: object; change: object | null; opts: object }>())

  const optionsOf = useCallback(
    (tool: T): object => {
      const key = tool.optionsKey
      const from = [kept[key], keptHere[key], passing[key]]
      const last = lastRead.current.get(key)
      const unchanged = last !== undefined && last.from.every((part, i) => part === from[i])
      const held = unchanged
        ? last.held
        : { ...firstOptionsOf(tool), ...optionsIn(from[0], tool.keeps), ...optionsIn(from[1], tool.keepsHere), ...from[2] }
      const change = tool.fitted(ctxRef.current, held)
      if (unchanged && sameTree(change, last.change)) return last.opts
      const opts = change ? { ...held, ...change } : held
      lastRead.current.set(key, { from, held, change, opts })
      return opts
    },
    [kept, keptHere, passing, firstOptionsOf]
  )

  const setOptionsOf = useCallback(
    (tool: T, patch: object) => {
      const key = tool.optionsKey
      const here = place === undefined ? [] : tool.keepsHere
      const remember = (at: string, keys: readonly PropertyKey[]) => {
        const mine = optionsIn(patch, keys)
        if (Object.keys(mine).length === 0) return
        const all = peekViewPlace(at, NO_OPTIONS)
        setViewPlace(at, { ...all, [key]: { ...all[key], ...mine } })
      }
      remember(KEPT_OPTIONS, tool.keeps)
      if (place !== undefined) remember(keptOptionsAt(place), here)
      const rest = optionsIn(patch, Object.keys(patch).filter((k) => !tool.keeps.includes(k) && !here.includes(k)))
      if (Object.keys(rest).length > 0) setPassing((cur) => ({ ...cur, [key]: { ...cur[key], ...rest } }))
    },
    [place]
  )

  const propsOf = useCallback(
    (tool: T) => ({ ctx: ctxRef.current, opts: optionsOf(tool), setOpts: (patch: object) => setOptionsOf(tool, patch) }),
    [optionsOf, setOptionsOf]
  )

  const switchTo = useCallback(
    (nextId: string, patch: object | undefined, picked: boolean) => {
      const next = tools.find((t) => t.id === nextId)
      if (!next) return
      if (picked) onPickRef.current?.(next)
      if (patch) setOptionsOf(next, patch)
      const props = propsOf(next)
      const nextProps = patch ? { ...props, opts: { ...props.opts, ...patch } } : props
      const cur = activeIdRef.current
      const target = next.run ? fallbackToolId : nextId
      if (cur !== target) {
        previousToolRef.current = cur
        activeIdRef.current = target
        tools.find((t) => t.id === cur)?.onDisarm?.(ctxRef.current)
        setActiveToolId(target)
        if (!next.run) next.onArm?.(nextProps)
      }
      next.run?.(nextProps)
    },
    [tools, setOptionsOf, propsOf, fallbackToolId]
  )

  /** Picks a tool (from its button, key, catalog card or menu), optionally setting some of its options. */
  const selectTool = useCallback((nextId: string, patch?: object) => switchTo(nextId, patch, true), [switchTo])

  /** A toolbar click: picks the tool, or turns it off (back to the fallback tool) when it is already the active one. */
  const toggleTool = useCallback(
    (id: string) => (id === activeIdRef.current && id !== fallbackToolId ? switchTo(fallbackToolId, undefined, false) : switchTo(id, undefined, true)),
    [switchTo, fallbackToolId]
  )

  /** Returns to the fallback tool (a placement finished, Escape). */
  const disarm = useCallback(() => switchTo(fallbackToolId, undefined, false), [switchTo, fallbackToolId])

  /** Right-click on the canvas: the active tool lets go of what it holds; holding nothing, the tool is left. */
  const letGo = useCallback(() => {
    if (!activeTool) return
    const props = propsOf(activeTool)
    const patch = activeTool.letGo(props)
    if (patch) props.setOpts(patch)
    else if (activeTool.id !== fallbackToolId) switchTo(fallbackToolId, undefined, false)
  }, [activeTool, propsOf, switchTo, fallbackToolId])

  const completeAction = useCallback(
    (keepArmed = false) => {
      if (activeTool?.mode === 'one-shot' && !keepArmed) selectTool(previousToolRef.current || fallbackToolId)
    },
    [activeTool, fallbackToolId, selectTool]
  )

  /** Changes the options of every tool that answers `change` (for example when a new tileset is picked). */
  const updateOptions = useCallback((change: (tool: T, opts: object) => object | null) => {
    for (const tool of tools) {
      const patch = change(tool, optionsOf(tool))
      if (patch) setOptionsOf(tool, patch)
    }
  }, [tools, optionsOf, setOptionsOf])

  /**
   * The tools' keys as keybind actions for the editor's `useKeyActions`: each tool's shortcut and its other picking keys work in
   * any state; its `whileActive` keys only in its own state, `toolKeyState(id)`.
   */
  const keys = useMemo<KeyAction[]>(() => {
    if (!keysEnabled) return []
    const pick = (tool: T, opts?: object) => {
      if (keyAgainLeaves && tool.id === activeIdRef.current && tool.id !== fallbackToolId) selectTool(fallbackToolId)
      else selectTool(tool.id, opts)
    }
    const patchOf = (tool: T, k: ToolKey<any, any>) => (typeof k.opts === 'function' ? k.opts(optionsOf(tool)) : k.opts)
    return tools.flatMap((tool) => [
      ...(tool.shortcut ? [{ id: toolKeybindId(tool.id), state: ANY_STATE, run: () => pick(tool) }] : []),
      ...tool.keys.map((k: ToolKey<any, any>) => ({
        id: toolKeybindId(tool.id, k.id),
        state: k.whileActive ? toolKeyState(tool.id) : ANY_STATE,
        ...(k.overridesAny ? { overridesAny: true } : {}),
        run: () => {
          if (k.run) return k.run(propsOf(tool))
          if (k.whileActive) return setOptionsOf(tool, patchOf(tool, k) ?? {})
          pick(tool, patchOf(tool, k))
        }
      }))
    ])
  }, [tools, keysEnabled, keyAgainLeaves, fallbackToolId, selectTool, optionsOf, setOptionsOf, propsOf])

  return {
    tools,
    activeToolId: activeTool?.id ?? fallbackToolId,
    activeTool,
    /** True while any tool but the fallback is active. */
    busy: Boolean(activeTool && activeTool.id !== fallbackToolId),
    isArmed: activeTool?.mode === 'armed',
    isOneShot: activeTool?.mode === 'one-shot',
    propsOf,
    optionsOf,
    setOptionsOf,
    updateOptions,
    selectTool,
    toggleTool,
    disarm,
    letGo,
    completeAction,
    keys,
    /** The key state the active tool is in, for `useKeyActions`. */
    keyState: toolKeyState(activeTool?.id ?? fallbackToolId)
  }
}
