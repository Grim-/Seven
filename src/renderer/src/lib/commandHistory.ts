import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type SetStateAction } from 'react'
import type { CanvasHistory } from '../components/canvasEditor/types'

/**
 * Standard Command Pattern contract for undoable editor operations.
 * Every user mutation executes through a concrete `EditorCommand` with deterministic
 * `execute()` and `undo()` methods, optional coalescing (`mergeKey`) for rapid
 * typing/slider drags, and a human-readable `label` for Undo/Redo UI tooltips.
 */
export interface EditorCommand {
  readonly label: string
  /** Consecutive commands sharing a non-empty `mergeKey` within `mergeWindowMs` coalesce into one undo step. */
  readonly mergeKey?: string
  /**
   * Does (or does again) what it does. One that takes a while gives a promise, and the history takes no other step until
   * it settles; it reports its own failure and its promise never rejects.
   */
  execute(): void | Promise<void>
  /** Takes it back; a promise as for `execute`. */
  undo(): void | Promise<void>
  /** It leaves the history for good (pushed out, or what could be redone is replaced or cleared): let go of what it keeps. */
  dispose?(): void
  /** Optional custom coalescing strategy. Defaults to preserving original `undo()` and taking latest `execute()`. */
  mergeWith?(next: EditorCommand): EditorCommand
}

export interface CommandHistorySnapshot {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly undoLabel: string | null
  readonly redoLabel: string | null
  readonly undoCount: number
  readonly redoCount: number
}

interface StackEntry {
  command: EditorCommand
  timestamp: number
}

const DEFAULT_MAX_DEPTH = 100
const DEFAULT_MERGE_WINDOW_MS = 650

function coalesceCommands(prev: EditorCommand, next: EditorCommand): EditorCommand {
  if (prev.mergeWith) return prev.mergeWith(next)
  return {
    label: next.label,
    mergeKey: next.mergeKey,
    execute: () => next.execute(),
    undo: () => prev.undo(),
    dispose: () => {
      prev.dispose?.()
      next.dispose?.()
    }
  }
}

/**
 * Stateful Command Pattern history stack supporting `execute`, `undo`, `redo`,
 * time-windowed command coalescing, bounded depth, and React subscription.
 */
export class CommandHistory {
  private undoStack: StackEntry[] = []
  private redoStack: StackEntry[] = []
  private readonly listeners = new Set<() => void>()
  private readonly maxDepth: number
  private readonly mergeWindowMs: number
  private cachedSnapshot: CommandHistorySnapshot
  /** A step that takes a while is under way: no other is taken until it settles. */
  private settling = false

  constructor(options?: { maxDepth?: number; mergeWindowMs?: number }) {
    this.maxDepth = Math.max(1, options?.maxDepth ?? DEFAULT_MAX_DEPTH)
    this.mergeWindowMs = Math.max(0, options?.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS)
    this.cachedSnapshot = this.buildSnapshot()
  }

  private buildSnapshot(): CommandHistorySnapshot {
    const topUndo = this.undoStack[this.undoStack.length - 1]?.command
    const topRedo = this.redoStack[this.redoStack.length - 1]?.command
    return {
      canUndo: !this.settling && this.undoStack.length > 0,
      canRedo: !this.settling && this.redoStack.length > 0,
      undoLabel: topUndo?.label ?? null,
      redoLabel: topRedo?.label ?? null,
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length
    }
  }

  private notify(): void {
    this.cachedSnapshot = this.buildSnapshot()
    for (const listener of this.listeners) listener()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): CommandHistorySnapshot => this.cachedSnapshot

  get canUndo(): boolean {
    return this.cachedSnapshot.canUndo
  }

  get canRedo(): boolean {
    return this.cachedSnapshot.canRedo
  }

  execute(command: EditorCommand): void {
    this.settle(command.execute())
    this.record(command)
  }

  /** Puts a command already done on the history as the newest step (what could be redone goes). */
  record(command: EditorCommand): void {
    const now = Date.now()
    const top = this.undoStack[this.undoStack.length - 1]
    if (
      top &&
      command.mergeKey &&
      top.command.mergeKey === command.mergeKey &&
      now - top.timestamp <= this.mergeWindowMs
    ) {
      top.command = coalesceCommands(top.command, command)
      top.timestamp = now
    } else {
      this.undoStack.push({ command, timestamp: now })
      if (this.undoStack.length > this.maxDepth) {
        for (const gone of this.undoStack.splice(0, this.undoStack.length - this.maxDepth)) gone.command.dispose?.()
      }
    }
    this.dropRedo()
    this.notify()
  }

  private dropRedo(): void {
    for (const gone of this.redoStack) gone.command.dispose?.()
    this.redoStack.length = 0
  }

  /** A step that gives a promise holds the history until it settles. */
  private settle(result: void | Promise<void>): void {
    if (!result) return
    this.settling = true
    void result.finally(() => {
      this.settling = false
      this.notify()
    })
  }

  undo(): boolean {
    if (this.settling) return false
    const entry = this.undoStack.pop()
    if (!entry) return false
    this.settle(entry.command.undo())
    this.redoStack.push({ command: entry.command, timestamp: Date.now() })
    this.notify()
    return true
  }

  /** Cancels an in-progress command on top of the undo stack: rolls it back and discards it without adding to redo. */
  abort(command: EditorCommand): boolean {
    if (this.settling) return false
    const top = this.undoStack[this.undoStack.length - 1]
    if (!top || top.command !== command) return false
    this.undoStack.pop()
    this.settle(top.command.undo())
    top.command.dispose?.()
    this.notify()
    return true
  }

  redo(): boolean {
    if (this.settling) return false
    const entry = this.redoStack.pop()
    if (!entry) return false
    this.settle(entry.command.execute())
    this.undoStack.push({ command: entry.command, timestamp: Date.now() })
    this.notify()
    return true
  }

  clear(): void {
    if (!this.undoStack.length && !this.redoStack.length) return
    for (const gone of this.undoStack) gone.command.dispose?.()
    this.undoStack.length = 0
    this.dropRedo()
    this.notify()
  }
}

/** True when keyboard focus is inside a text box (a field, an editor, or anything marked as a text box) where typing must win over shortcuts. */
export function isEditableKeyboardTarget(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node) return false
  if (
    node.tagName === 'INPUT' ||
    node.tagName === 'TEXTAREA' ||
    node.tagName === 'SELECT' ||
    node.isContentEditable
  ) {
    return true
  }
  return Boolean(node.closest?.('[contenteditable="true"], [role="textbox"], [role="searchbox"], .cm-editor, .ProseMirror'))
}

/**
 * A scoped `CommandHistory` (reset when `scopeKey` changes, let go when the editor closes). Its owner is not drawn again
 * for each step: what shows the steps reads them itself (`useHistorySteps`).
 */
export function useOwnHistory(scopeKey: string, options?: { maxDepth?: number; mergeWindowMs?: number }): CommandHistory {
  const historyRef = useRef<CommandHistory | null>(null)
  const scopeRef = useRef<string>(scopeKey)

  if (!historyRef.current) {
    historyRef.current = new CommandHistory(options)
  }

  // What the steps keep is let go when the editor closes.
  useEffect(() => () => historyRef.current?.clear(), [])

  useEffect(() => {
    if (scopeRef.current !== scopeKey) {
      scopeRef.current = scopeKey
      historyRef.current?.clear()
    }
  }, [scopeKey])

  return historyRef.current
}

/** What a history can undo and redo now, drawing what calls this again as that changes. */
export const useHistorySteps = (history: CommandHistory): CommandHistorySnapshot =>
  useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot)

/**
 * A scoped history (`useOwnHistory`) with its steps, exposing both command execution and a `CanvasHistory` adapter for
 * `CanvasEditorShell` / `NodeGraphEditor`; its owner is drawn again with each step.
 */
export function useCommandHistory(
  scopeKey: string,
  options?: { maxDepth?: number; mergeWindowMs?: number }
) {
  const history = useOwnHistory(scopeKey, options)
  const snap = useHistorySteps(history)

  const execute = useCallback((cmd: EditorCommand) => history.execute(cmd), [history])
  const record = useCallback((cmd: EditorCommand) => history.record(cmd), [history])
  const undo = useCallback(() => history.undo(), [history])
  const redo = useCallback(() => history.redo(), [history])
  const clear = useCallback(() => history.clear(), [history])

  const canvasHistory = useMemo<CanvasHistory>(
    () => ({
      canUndo: snap.canUndo,
      canRedo: snap.canRedo,
      undoLabel: snap.undoLabel,
      redoLabel: snap.redoLabel,
      undo: () => {
        history.undo()
      },
      redo: () => {
        history.redo()
      }
    }),
    [history, snap.canUndo, snap.canRedo, snap.undoLabel, snap.redoLabel]
  )

  return {
    history,
    execute,
    record,
    undo,
    redo,
    clear,
    canUndo: snap.canUndo,
    canRedo: snap.canRedo,
    undoLabel: snap.undoLabel,
    redoLabel: snap.redoLabel,
    undoCount: snap.undoCount,
    redoCount: snap.redoCount,
    canvasHistory
  }
}

/** Sets an undoable state: each call is one undo step (`label` names it; calls sharing `mergeKey` merge into one). */
export type UndoableSetter<T> = (update: SetStateAction<T>, label?: string, mergeKey?: string) => void

/**
 * `useState` whose every change is undoable (Ctrl+Z / Ctrl+Y through the returned `CanvasHistory`).
 * The history resets when `scopeKey` changes.
 */
export function useUndoableState<T>(scopeKey: string, initial: T | (() => T)): readonly [T, UndoableSetter<T>, CanvasHistory] {
  const [state, setState] = useState(initial)
  const latest = useRef(state)
  latest.current = state
  const { execute, canvasHistory } = useCommandHistory(scopeKey)
  const set = useCallback<UndoableSetter<T>>(
    (update, label = 'Edit', mergeKey) => {
      const before = latest.current
      const after = typeof update === 'function' ? (update as (prev: T) => T)(before) : update
      if (Object.is(before, after)) return
      const apply = (value: T) => {
        latest.current = value
        setState(value)
      }
      execute({ label, mergeKey, execute: () => apply(after), undo: () => apply(before) })
    },
    [execute]
  )
  return [state, set, canvasHistory] as const
}

