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
  execute(): void
  undo(): void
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
    undo: () => prev.undo()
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

  constructor(options?: { maxDepth?: number; mergeWindowMs?: number }) {
    this.maxDepth = Math.max(1, options?.maxDepth ?? DEFAULT_MAX_DEPTH)
    this.mergeWindowMs = Math.max(0, options?.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS)
    this.cachedSnapshot = this.buildSnapshot()
  }

  private buildSnapshot(): CommandHistorySnapshot {
    const topUndo = this.undoStack[this.undoStack.length - 1]?.command
    const topRedo = this.redoStack[this.redoStack.length - 1]?.command
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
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

  execute(command: EditorCommand): void {
    command.execute()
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
        this.undoStack.splice(0, this.undoStack.length - this.maxDepth)
      }
    }
    this.redoStack.length = 0
    this.notify()
  }

  undo(): boolean {
    const entry = this.undoStack.pop()
    if (!entry) return false
    entry.command.undo()
    this.redoStack.push({ command: entry.command, timestamp: Date.now() })
    this.notify()
    return true
  }

  redo(): boolean {
    const entry = this.redoStack.pop()
    if (!entry) return false
    entry.command.execute()
    this.undoStack.push({ command: entry.command, timestamp: Date.now() })
    this.notify()
    return true
  }

  clear(): void {
    if (!this.undoStack.length && !this.redoStack.length) return
    this.undoStack.length = 0
    this.redoStack.length = 0
    this.notify()
  }
}

/** True when keyboard focus is inside a text/rich input where native text undo should win. */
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
  return Boolean(node.closest?.('[contenteditable="true"], .cm-editor, .ProseMirror'))
}

/**
 * React hook managing a scoped `CommandHistory` instance (automatically reset when `scopeKey` changes)
 * and exposing both command execution and a `CanvasHistory` adapter for `CanvasEditorShell` / `NodeGraphEditor`.
 */
export function useCommandHistory(
  scopeKey: string,
  options?: { maxDepth?: number; mergeWindowMs?: number }
) {
  const historyRef = useRef<CommandHistory | null>(null)
  const scopeRef = useRef<string>(scopeKey)

  if (!historyRef.current) {
    historyRef.current = new CommandHistory(options)
  }

  useEffect(() => {
    if (scopeRef.current !== scopeKey) {
      scopeRef.current = scopeKey
      historyRef.current?.clear()
    }
  }, [scopeKey])

  const history = historyRef.current
  const snap = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot)

  const execute = useCallback((cmd: EditorCommand) => history.execute(cmd), [history])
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

/**
 * Runs Ctrl+Z (undo), Ctrl+Shift+Z or Ctrl+Y (redo) against `history`. True when the key was one of them,
 * so a caller's own key handling stops there.
 */
export function undoKey(e: KeyboardEvent, history: Pick<CanvasHistory, 'canUndo' | 'canRedo' | 'undo' | 'redo'> | undefined): boolean {
  if (!(e.ctrlKey || e.metaKey)) return false
  const key = e.key.toLowerCase()
  const redo = key === 'y' || (key === 'z' && e.shiftKey)
  if (!redo && key !== 'z') return false
  if (redo ? history?.canRedo : history?.canUndo) {
    e.preventDefault()
    if (redo) history?.redo()
    else history?.undo()
  }
  return true
}

/** Undo and redo keys for a screen, ignored while typing in a field. */
export function useUndoKeys(history: CanvasHistory | undefined): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) return
      undoKey(e, history)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [history])
}
