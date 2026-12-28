import type { RefObject } from 'react'
import { ANY_STATE, keySpec, registerKeybinds, useKeyActions } from '../store/keybinds'

/** The event target is a text field (or inside one), so single-key shortcuts should leave it alone. */
export function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]') !== null
}

const FOCUS_SEARCH_KEY = 'app.focusSearch'
registerKeybinds([{ id: FOCUS_SEARCH_KEY, group: 'app', label: 'Focus the list search', hint: 'Puts the cursor in the search box of the list on screen.', defaultSpec: keySpec('Slash') }])

/** The focus-search key focuses `ref` while `enabled`, unless the user is already typing in a field. */
export function useSlashFocus(ref: RefObject<HTMLInputElement | null>, enabled = true): void {
  useKeyActions([{ id: FOCUS_SEARCH_KEY, state: ANY_STATE, run: () => ref.current?.focus() }], [], enabled)
}
