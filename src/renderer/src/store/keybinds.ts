import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { isEditableKeyboardTarget } from '../lib/commandHistory'
import { noteFailure } from './problems'
import { forgetStored, readStored, writeStored } from '../lib/stored'

export interface KeybindSpec {
  code: string
  ctrl?: boolean
  shift?: boolean
  alt?: boolean
  display: string
}

/** A titled group of keybinds in Settings → Keybinds, registered by whatever owns its keys. */
export interface KeybindGroupDef {
  id: string
  title: string
  order: number
}

export interface KeybindDef {
  id: string
  /** A registered `KeybindGroupDef` id. */
  group: string
  label: string
  hint: string
  defaultSpec: KeybindSpec
  /** A key held down while doing something else (pan, resize): it may be a modifier on its own, like Ctrl. */
  held?: boolean
}

const KEY_LABELS: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Del',
  Escape: 'Esc',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/'
}

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight'
])

const BUILT_IN_KEYBINDS: KeybindDef[] = [
  // App and navigation
  { id: 'app.search', group: 'app', label: 'Search everything', hint: 'Open the command and library search palette.', defaultSpec: { code: 'KeyK', ctrl: true, display: 'Ctrl+K' } },
  { id: 'app.playMode', group: 'app', label: 'Toggle Play / Chat view', hint: 'Switch between Chat and Play.', defaultSpec: { code: 'KeyG', ctrl: true, shift: true, display: 'Ctrl+Shift+G' } },
  { id: 'app.plainLook', group: 'app', label: 'Seven theme', hint: 'Switch to the Seven theme, and back again, without opening Settings.', defaultSpec: { code: 'Digit0', ctrl: true, alt: true, display: 'Ctrl+Alt+0' } },
  { id: 'app.settingsSearch', group: 'app', label: 'Focus Settings search', hint: 'Focus the search box inside Settings.', defaultSpec: { code: 'Slash', display: '/' } },

  // Chat and commands
  { id: 'chat.cycleMode', group: 'chat', label: 'Chat view mode overview', hint: 'Open or close the chat view mode switcher (Default, Tabletop, Cinema) outside text inputs.', defaultSpec: { code: 'KeyV', shift: true, display: 'Shift+V' } },
  { id: 'chat.cinema', group: 'chat', label: 'Toggle Cinema view', hint: 'Enter or leave full-screen Cinema chat directly.', defaultSpec: { code: 'KeyF', ctrl: true, shift: true, display: 'Ctrl+Shift+F' } },
  { id: 'chat.stop', group: 'chat', label: 'Stop response', hint: 'Abort the running agent response in the active chat.', defaultSpec: { code: 'Escape', shift: true, display: 'Shift+Esc' } },

  // Tabletop and SurfaceTops
  { id: 'tabletop.surfaceSwitcher', group: 'tabletop', label: 'SurfaceTop overview', hint: 'Open or close the SurfaceTop switcher map.', defaultSpec: { code: 'Space', ctrl: true, display: 'Ctrl+Space' } },
  { id: 'tabletop.focusSlate', group: 'tabletop', label: 'Focus / maximize hovered slate', hint: 'Maximize the slate under your mouse cursor, or return it back when already maximized.', defaultSpec: { code: 'KeyF', display: 'F' } },

  // Files and viewer
  { id: 'files.parentFolder', group: 'files', label: 'Parent folder', hint: 'Go up one folder in the file explorer.', defaultSpec: { code: 'ArrowUp', alt: true, display: 'Alt+Up' } },
  { id: 'files.selectAll', group: 'files', label: 'Select all in folder', hint: 'Select every item in the open folder or file list.', defaultSpec: { code: 'KeyA', ctrl: true, display: 'Ctrl+A' } },
  { id: 'viewer.prev', group: 'files', label: 'Previous picture', hint: 'Step back in the fullscreen picture viewer.', defaultSpec: { code: 'ArrowLeft', display: 'Left' } },
  { id: 'viewer.next', group: 'files', label: 'Next picture', hint: 'Step forward in the fullscreen picture viewer.', defaultSpec: { code: 'ArrowRight', display: 'Right' } },
  { id: 'viewer.playPause', group: 'files', label: 'Play / pause slideshow', hint: 'Pause or resume timed slideshows in the picture viewer.', defaultSpec: { code: 'Space', display: 'Space' } },

  // Tactical Play and Target HUD
  { id: 'tactical.targetTalk', group: 'tactical', label: 'Talk to target', hint: 'Start dialogue with the selected target in Play.', defaultSpec: { code: 'KeyT', display: 'T' } },
  { id: 'tactical.targetApproach', group: 'tactical', label: 'Approach target', hint: 'Move toward the selected target in Play.', defaultSpec: { code: 'KeyA', display: 'A' } },
  { id: 'tactical.targetAttack', group: 'tactical', label: 'Attack / engage target', hint: 'Strike or start combat with the selected target.', defaultSpec: { code: 'KeyF', display: 'F' } },
  { id: 'tactical.dodge', group: 'tactical', label: 'Combat Dodge', hint: 'Use the Dodge maneuver on your combat turn.', defaultSpec: { code: 'KeyZ', display: 'Z' } },
  { id: 'tactical.disengage', group: 'tactical', label: 'Combat Disengage', hint: 'Trigger Disengage hint on your combat turn.', defaultSpec: { code: 'KeyX', display: 'X' } },
  { id: 'tactical.parley', group: 'tactical', label: 'Combat Parley', hint: 'Open dialogue with your combat target.', defaultSpec: { code: 'KeyP', display: 'P' } },

  // Effects editor
  { id: 'effects.duplicate', group: 'effects', label: 'Duplicate effect piece', hint: 'Clone the selected effect piece in the Effects editor.', defaultSpec: { code: 'KeyD', ctrl: true, display: 'Ctrl+D' } },
  { id: 'effects.moveUp', group: 'effects', label: 'Move effect piece up', hint: 'Move the selected effect piece earlier.', defaultSpec: { code: 'ArrowUp', alt: true, display: 'Alt+Up' } },
  { id: 'effects.moveDown', group: 'effects', label: 'Move effect piece down', hint: 'Move the selected effect piece later.', defaultSpec: { code: 'ArrowDown', alt: true, display: 'Alt+Down' } },
  { id: 'effects.add', group: 'effects', label: 'Add effect piece', hint: 'Insert a new piece after the selected effect.', defaultSpec: { code: 'KeyA', display: 'A' } },
  { id: 'effects.delete', group: 'effects', label: 'Remove effect piece', hint: 'Delete the selected effect piece.', defaultSpec: { code: 'Delete', display: 'Del' } }
]

const groups = new Map<string, KeybindGroupDef>()
const defs = new Map<string, KeybindDef>()

/** Adds a group of keybinds to Settings → Keybinds. */
export function registerKeybindGroup(group: KeybindGroupDef): void {
  groups.set(group.id, group)
}

/** Adds keybinds (rebindable in Settings, saved per user); the owner of a key registers it, nothing lists them centrally. */
export function registerKeybinds(list: readonly KeybindDef[]): void {
  for (const def of list) defs.set(def.id, def)
}

/** Takes keybinds back out (what an unloaded Module registered). */
export function unregisterKeybinds(ids: readonly string[]): void {
  for (const id of ids) defs.delete(id)
}

export const keybindGroups = (): KeybindGroupDef[] => [...groups.values()].sort((a, b) => a.order - b.order)
export const keybindsIn = (group: string): KeybindDef[] => [...defs.values()].filter((d) => d.group === group)
export const keybindDef = (id: string): KeybindDef | null => defs.get(id) ?? null

registerKeybindGroup({ id: 'app', title: 'App and navigation', order: 10 })
registerKeybindGroup({ id: 'chat', title: 'Chat and commands', order: 20 })
registerKeybindGroup({ id: 'tabletop', title: 'Tabletop and SurfaceTops', order: 30 })
registerKeybindGroup({ id: 'files', title: 'Files and picture viewer', order: 40 })
registerKeybindGroup({ id: 'tactical', title: 'Tactical Play and targets', order: 50 })
registerKeybindGroup({ id: 'effects', title: 'Effects editor', order: 60 })
registerKeybinds(BUILT_IN_KEYBINDS)

const STORAGE_KEY = 'seven.keybinds.v1'

/** The user's own bindings; a keybind not in them uses its default. */
function loadBindings(): Record<string, KeybindSpec> {
  const saved = readStored<Record<string, KeybindSpec> | null>(STORAGE_KEY, null)
  return saved && typeof saved === 'object' ? saved : {}
}

function keyName(code: string, key: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^Numpad\d$/.test(code)) return `Num${code.slice(6)}`
  if (KEY_LABELS[code]) return KEY_LABELS[code]
  return key.length === 1 ? key.toUpperCase() : key
}

/**
 * Convert a keyboard event into a bindable KeybindSpec, or null if only modifiers were pressed.
 * Unmodified Escape is reserved to cancel recording (`false` signal handled by caller); modified Esc (e.g. Shift+Esc) is bindable.
 */
/** The spec a key press records; a modifier on its own records only for a `held` keybind. */
export function keybindFromEvent(e: KeyboardEvent, held = false): KeybindSpec | 'cancel' | null {
  if (MODIFIER_CODES.has(e.code)) return held ? { code: e.code, display: keyName(e.code, e.key) } : null
  const ctrl = Boolean(e.ctrlKey || e.metaKey)
  const shift = Boolean(e.shiftKey)
  const alt = Boolean(e.altKey)
  if (e.code === 'Escape' && !ctrl && !shift && !alt) return 'cancel'

  const parts = [ctrl ? 'Ctrl' : null, alt ? 'Alt' : null, shift ? 'Shift' : null, keyName(e.code, e.key)].filter(Boolean)
  return {
    code: e.code,
    ...(ctrl ? { ctrl: true } : {}),
    ...(shift ? { shift: true } : {}),
    ...(alt ? { alt: true } : {}),
    display: parts.join('+')
  }
}

export function specEquals(a: KeybindSpec, b: KeybindSpec): boolean {
  return (
    a.code === b.code &&
    Boolean(a.ctrl) === Boolean(b.ctrl) &&
    Boolean(a.shift) === Boolean(b.shift) &&
    Boolean(a.alt) === Boolean(b.alt)
  )
}

interface KeybindsState {
  bindings: Record<string, KeybindSpec>
  setBinding: (id: string, spec: KeybindSpec) => void
  clearBinding: (id: string) => void
  resetBinding: (id: string) => void
  resetAll: () => void
  /** Every keybind of one group back to its default. */
  resetGroup: (group: string) => void
}

export const useKeybinds = create<KeybindsState>((set) => ({
  bindings: loadBindings(),
  setBinding: (id, spec) =>
    set((s) => {
      const next = { ...s.bindings, [id]: spec }
      writeStored(STORAGE_KEY, next)
      return { bindings: next }
    }),
  clearBinding: (id) =>
    set((s) => {
      const next = { ...s.bindings, [id]: { code: '', display: 'Unbound' } }
      writeStored(STORAGE_KEY, next)
      return { bindings: next }
    }),
  resetBinding: (id) =>
    set((s) => {
      const def = defs.get(id)?.defaultSpec
      if (!def) return s
      const next = { ...s.bindings, [id]: def }
      writeStored(STORAGE_KEY, next)
      return { bindings: next }
    }),
  resetGroup: (group) =>
    set((s) => {
      const next = Object.fromEntries(Object.entries(s.bindings).filter(([id]) => defs.get(id)?.group !== group))
      writeStored(STORAGE_KEY, next)
      return { bindings: next }
    }),
  resetAll: () =>
    set(() => {
      forgetStored(STORAGE_KEY)
      return { bindings: {} }
    })
}))

export function getKeybind(id: string): KeybindSpec {
  return useKeybinds.getState().bindings[id] ?? defs.get(id)?.defaultSpec ?? { code: '', display: 'Unbound' }
}

export function useKeybindLabel(id: string): string {
  return useKeybinds((s) => s.bindings[id]?.display ?? defs.get(id)?.defaultSpec.display ?? 'Unbound')
}

const FUNCTION_KEY = /^F([1-9]|1\d|2[0-4])$/

export function isFunctionKey(code: string): boolean {
  return FUNCTION_KEY.test(code)
}

/**
 * True when focus is inside a text/form input and the key should go to typing rather than triggering a keybind.
 * Function keys (F1-F24) do not insert characters and remain active even while an input is focused.
 */
export function isTypingTarget(e: Pick<KeyboardEvent, 'target' | 'code'>): boolean {
  if (isFunctionKey(e.code)) return false
  const el = e.target
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  return Boolean(el.closest('input, textarea, select'))
}

export function matchesKeybind(id: string, e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>): boolean {
  const spec = getKeybind(id)
  if (!spec.code) return false
  if (MODIFIER_CODES.has(spec.code)) return e.code === spec.code
  return (
    e.code === spec.code &&
    Boolean(spec.ctrl) === Boolean(e.ctrlKey || e.metaKey) &&
    Boolean(spec.shift) === Boolean(e.shiftKey) &&
    Boolean(spec.alt) === Boolean(e.altKey)
  )
}

/** The spec of a plain key named as people write it (`F`, `7`, `Enter`, `Backspace`, `Delete`), for a keybind's default. */
export function keySpec(name: string): KeybindSpec {
  const code = /^[a-z]$/i.test(name) ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : name
  return { code, display: keyName(code, name) }
}

/** The state that is always on: a key bound in it works whatever else is on. */
export const ANY_STATE = 'any'

/**
 * A registered keybind put to work in one state of an editor. States are named `group:value` (`tool:paint`,
 * `selected:region`); two states of one group are never on together, states of different groups can be.
 */
export interface KeyAction {
  /** A registered keybind id; the key is whatever the user bound it to. */
  id: string
  state: string
  /** While its state is on it takes the key from an action of the any state, declared so it is not a clash. */
  overridesAny?: boolean
  run(): void
  /** Only while this holds; otherwise the key is left for anything else to use. */
  when?: () => boolean
  /** A held key fires it once, not again on the key's repeats. */
  once?: boolean
  /** Also while typing in a field (or only while this holds): for keys typing never makes, like Ctrl+K. */
  inFields?: boolean | (() => boolean)
  /** Ahead of the page's own key handling, which then never sees the key (a field's own Escape, say). */
  first?: boolean
}

const stateGroup = (state: string) => state.split(':')[0]
const togetherOn = (a: string, b: string) => a === ANY_STATE || b === ANY_STATE || a === b || stateGroup(a) !== stateGroup(b)
const declaredOverride = (a: KeyAction, b: KeyAction) => (a.state === ANY_STATE && b.overridesAny) || (b.state === ANY_STATE && a.overridesAny)

/**
 * Every pair of different keybinds bound to the same key while both their states can be on, as plain text; empty when
 * sound. One keybind put to work in several places (Delete in two editors) is one meaning: the first whose `when` holds runs.
 */
export function keyClashes(actions: readonly KeyAction[]): string[] {
  const clashes: string[] = []
  actions.forEach((a, i) => {
    const spec = getKeybind(a.id)
    if (!spec.code) return
    for (const b of actions.slice(i + 1)) {
      if (a.id !== b.id && specEquals(spec, getKeybind(b.id)) && togetherOn(a.state, b.state) && !declaredOverride(a, b))
        clashes.push(`${spec.display} is both "${defs.get(a.id)?.label ?? a.id}" (${a.state}) and "${defs.get(b.id)?.label ?? b.id}" (${b.state})`)
    }
  })
  return clashes
}

/** What a key press does among the actions that are on (only those working in fields while `typing`): one overriding the any state ahead of the rest. */
export function keyActionFor(on: readonly KeyAction[], e: KeyboardEvent, typing = false): KeyAction | null {
  const inFields = (a: KeyAction) => (typeof a.inFields === 'function' ? a.inFields() : Boolean(a.inFields))
  const hit = on.filter((a) => (!typing || inFields(a)) && (!a.once || !e.repeat) && matchesKeybind(a.id, e) && (!a.when || a.when()))
  return hit.find((a) => a.overridesAny) ?? hit[0] ?? null
}

/** A part of the app's keys: its actions, the states it is in now, and whether they work at all now. */
export interface MountedKeys {
  actions: readonly KeyAction[]
  states?: readonly string[]
  enabled?: boolean
}

/** Every shown part of the app's keys, by mount; one listener serves them all. */
const mounted = new Map<number, MountedKeys>()
let nextMount = 0
const reported = new Set<string>()

const onActions = (m: MountedKeys) => (m.enabled === false ? [] : m.actions.filter((a) => a.state === ANY_STATE || m.states?.includes(a.state)))

/** Clashes within a part in any of its states, and among everything on right now, sent to Problems once each. */
function reportClashes(part: MountedKeys): void {
  for (const clash of [...keyClashes(part.actions), ...keyClashes([...mounted.values()].flatMap(onActions))]) {
    if (reported.has(clash)) continue
    reported.add(clash)
    noteFailure('Keys', 'Two keys clash')(new Error(clash))
  }
}

/**
 * The key's action among those `first` (ahead of the page, which then never sees the key) or the rest (after it); the
 * part shown last (an overlay over a view) answers ahead of the parts under it.
 */
const dispatchOf = (first: boolean) => (e: KeyboardEvent) => {
  if (e.defaultPrevented) return
  const typing = isTypingTarget(e) || isEditableKeyboardTarget(document.activeElement)
  const on = [...mounted.values()].reverse().flatMap(onActions).filter((a) => Boolean(a.first) === first)
  const action = keyActionFor(on, e, typing)
  if (!action) return
  e.preventDefault()
  if (first) e.stopPropagation()
  action.run()
}
const dispatchFirst = dispatchOf(true)
const dispatch = dispatchOf(false)

/** Puts a part's keys to work until `unmount`; `update` when its actions or states change. Components use `useKeyActions`. */
export function mountKeyActions(part: MountedKeys): { update(part: MountedKeys): void; unmount(): void } {
  if (!mounted.size) {
    window.addEventListener('keydown', dispatchFirst, true)
    window.addEventListener('keydown', dispatch)
  }
  const id = nextMount++
  const update = (next: MountedKeys) => {
    mounted.set(id, next)
    reportClashes(next)
  }
  update(part)
  return {
    update,
    unmount: () => {
      mounted.delete(id)
      if (mounted.size) return
      window.removeEventListener('keydown', dispatchFirst, true)
      window.removeEventListener('keydown', dispatch)
    }
  }
}

/**
 * The keys of a part of the app while it is shown: each action runs when its key is pressed and its state is on
 * (`states` are the ones this part is in now), keys typed into a field left alone unless an action works in fields.
 * One app-wide listener serves every part; a key claimed twice, within this part in any of its states or across parts
 * on together, goes to Problems (also after a rebinding).
 */
export function useKeyActions(actions: readonly KeyAction[], states: readonly string[] = [], enabled = true): void {
  const handle = useRef<ReturnType<typeof mountKeyActions> | null>(null)
  useKeybinds((s) => s.bindings)
  useEffect(() => {
    const h = mountKeyActions({ actions: [] })
    handle.current = h
    return () => {
      handle.current = null
      h.unmount()
    }
  }, [])
  useEffect(() => {
    handle.current?.update({ actions, states, enabled })
  })
}

registerKeybindGroup({ id: 'editors', title: 'Editors', order: 65 })
registerKeybinds([
  { id: 'editor.delete', group: 'editors', label: 'Delete what is selected', hint: 'Removes the selection in a map or world editor.', defaultSpec: keySpec('Delete') },
  { id: 'editor.undo', group: 'editors', label: 'Undo', hint: 'Undo the last change in an editor.', defaultSpec: { code: 'KeyZ', ctrl: true, display: 'Ctrl+Z' } },
  { id: 'editor.redo', group: 'editors', label: 'Redo', hint: 'Redo what was undone in an editor.', defaultSpec: { code: 'KeyY', ctrl: true, display: 'Ctrl+Y' } },
  { id: 'editor.redoAlt', group: 'editors', label: 'Redo (second key)', hint: 'Also redoes in an editor.', defaultSpec: { code: 'KeyZ', ctrl: true, shift: true, display: 'Ctrl+Shift+Z' } },
  { id: 'editor.deleteBack', group: 'editors', label: 'Delete what is selected (second key)', hint: 'Also removes the selection.', defaultSpec: keySpec('Backspace') }
])

/** Delete (and its second key) removing what is selected, from any state; none while nothing is (`remove` null). */
export function deleteKeys(remove: (() => void) | null): KeyAction[] {
  return remove ? ['editor.delete', 'editor.deleteBack'].map((id) => ({ id, state: ANY_STATE, run: remove })) : []
}

/** The key a keybind is bound to now, for tooltips and tiles; undefined when it is unbound. */
export function keybindLabel(id: string): string | undefined {
  const spec = getKeybind(id)
  return spec.code ? spec.display : undefined
}

/** Undo and redo of an editor's history, from any state, each only while there is something to undo or redo. */
export function undoKeys(history: { canUndo: boolean; canRedo: boolean; undo(): void; redo(): void } | undefined): KeyAction[] {
  if (!history) return []
  return [
    { id: 'editor.undo', state: ANY_STATE, when: () => history.canUndo, run: () => history.undo() },
    ...['editor.redo', 'editor.redoAlt'].map((id) => ({ id, state: ANY_STATE, when: () => history.canRedo, run: () => history.redo() }))
  ]
}

/** Runs a board now (the map generator, a visual effect), whatever its live-run setting. */
export const RUN_BOARD_KEY = 'editor.runBoard'
registerKeybinds([{ id: RUN_BOARD_KEY, group: 'editors', label: 'Run the board now', hint: 'Runs the map generator or visual effect board and shows the result.', defaultSpec: { code: 'Enter', ctrl: true, display: 'Ctrl+Enter' } }])

/** Held to pan a canvas with the left mouse button. */
export const PAN_HOLD_KEY = 'canvas.panHold'
registerKeybinds([{ id: PAN_HOLD_KEY, group: 'editors', label: 'Hold to pan', hint: 'While held, dragging pans a canvas.', defaultSpec: { code: 'Space', display: 'Space' }, held: true }])

/**
 * Whether a registered keybind's key is held now (pressed outside a field, let go on release or when the window loses
 * focus), in a ref read by pointer handlers; `onChange` hears each change for what has to re-render.
 */
export function useKeyHeld(id: string, onChange?: (held: boolean) => void): { readonly current: boolean } {
  const held = useRef(false)
  useKeysHeld([id], (_id, next) => {
    held.current = next
    onChange?.(next)
  })
  return held
}

/**
 * Which of several registered keybinds' keys are held now (as `useKeyHeld`, for a set of them), in a ref read by
 * pointer handlers; `onChange` hears each change.
 */
export function useKeysHeld(ids: readonly string[], onChange?: (id: string, held: boolean) => void): { readonly current: ReadonlySet<string> } {
  const held = useRef(new Set<string>())
  const notify = useRef(onChange)
  notify.current = onChange
  const key = ids.join('|')
  useEffect(() => {
    const set = (id: string, next: boolean) => {
      if (held.current.has(id) === next) return
      if (next) held.current.add(id)
      else held.current.delete(id)
      notify.current?.(id, next)
    }
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e) || isEditableKeyboardTarget(document.activeElement)) return
      for (const id of ids) if (matchesKeybind(id, e)) set(id, true)
    }
    const up = (e: KeyboardEvent) => {
      for (const id of ids) if (e.code === getKeybind(id).code) set(id, false)
    }
    const blur = () => {
      for (const id of ids) set(id, false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return held
}

/** Saves the editor's work now. */
export const SAVE_KEY = 'editor.save'
registerKeybinds([{ id: SAVE_KEY, group: 'editors', label: 'Save', hint: 'Saves the open editor’s work.', defaultSpec: { code: 'KeyS', ctrl: true, display: 'Ctrl+S' } }])

registerKeybindGroup({ id: 'pickers', title: 'Overlays and pickers', order: 15 })
const PICKER_MOVES: readonly { id: string; label: string; key: string; dx: number; dy: number }[] = [
  { id: 'picker.left', label: 'Left', key: 'ArrowLeft', dx: -1, dy: 0 },
  { id: 'picker.right', label: 'Right', key: 'ArrowRight', dx: 1, dy: 0 },
  { id: 'picker.up', label: 'Up', key: 'ArrowUp', dx: 0, dy: -1 },
  { id: 'picker.down', label: 'Down', key: 'ArrowDown', dx: 0, dy: 1 }
]
const pickerNumberKey = (n: number) => `picker.number${n}`
registerKeybinds([
  ...PICKER_MOVES.map((m) => ({ id: m.id, group: 'pickers', label: `Move ${m.label.toLowerCase()}`, hint: `Moves ${m.label.toLowerCase()} in an open picker.`, defaultSpec: keySpec(m.key) })),
  { id: 'picker.choose', group: 'pickers', label: 'Choose', hint: 'Chooses what is lit in an open picker and closes it.', defaultSpec: keySpec('Enter') },
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: pickerNumberKey(n), group: 'pickers', label: `Choose number ${n}`, hint: `Chooses the picker’s choice numbered ${n}.`, defaultSpec: keySpec(String(n)) }))
])

/** A picker's keys (move, choose, choose by number), each only where the picker has it, ahead of the page under it while `state` is on. */
export function pickerKeys(state: string, picker: { move?(dx: number, dy: number): void; choose?(): void; pick?(n: number): void }): KeyAction[] {
  const { move, choose, pick } = picker
  return [
    ...(move ? PICKER_MOVES.map((m) => ({ id: m.id, state, overridesAny: true, run: () => move(m.dx, m.dy) })) : []),
    ...(choose ? [{ id: 'picker.choose', state, overridesAny: true, run: choose }] : []),
    ...(pick ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: pickerNumberKey(n), state, overridesAny: true, run: () => pick(n) })) : [])
  ]
}
