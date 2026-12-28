import { ANY_STATE, keySpec, registerKeybindGroup, registerKeybinds, type KeyAction } from '../../store/keybinds'
import { ACTION_BAR_PAGES } from './hud/actionSlots'

/** Play's keybinds (its screens register their own), rebindable in Settings → Keybinds and in Play's own settings. */
registerKeybindGroup({ id: 'play', title: 'Play (panels, combat and hotbar)', order: 55 })
registerKeybinds([
  { id: 'play.endTurn', group: 'play', label: 'End Combat Turn', hint: 'Finish the active player combat turn.', defaultSpec: keySpec('Space') },
  { id: 'play.pause', group: 'play', label: 'Pause / Resume Clock', hint: 'Pause or resume world time in Play.', defaultSpec: keySpec('P') },
  { id: 'play.cancel', group: 'play', label: 'Cancel / Clear Target', hint: 'Clear targeting or current Play selection.', defaultSpec: keySpec('Escape') },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: playSlotKey(n), group: 'play', label: `Action Slot ${n}`, hint: `Activate Play hotbar slot ${n}.`, defaultSpec: keySpec(String(n)) }))
])

/** The keybind id of hotbar slot `n` (1–9). */
export function playSlotKey(n: number): string {
  return `play.slot${n}`
}

/** Play's keybind ids; importing them is what registers Play's keys. */
export const PLAY_END_TURN_KEY = 'play.endTurn'
export const PLAY_PAUSE_KEY = 'play.pause'
export const PLAY_CANCEL_KEY = 'play.cancel'
export const NEXT_TARGET_KEY = 'play.nextTarget'
export const STRIKE_SLOT_KEY = 'play.strikeSlot'
export const DODGE_SLOT_KEY = 'play.dodgeSlot'
registerKeybinds([
  { id: NEXT_TARGET_KEY, group: 'play', label: 'Next target', hint: 'Steps to the next target in combat.', defaultSpec: keySpec('Tab') },
  { id: STRIKE_SLOT_KEY, group: 'play', label: 'Strike (number key)', hint: 'Strikes the target on your turn, from the tactical deck.', defaultSpec: keySpec('1') },
  { id: DODGE_SLOT_KEY, group: 'play', label: 'Dodge (number key)', hint: 'Dodges on your turn, from the tactical deck.', defaultSpec: keySpec('3') }
])
/** The keybind id of the key that shows action bar page `n`. */
export function playPageKey(n: number): string {
  return `play.page${n}`
}
registerKeybinds(
  Array.from({ length: ACTION_BAR_PAGES }, (_, i) => ({ id: playPageKey(i + 1), group: 'play', label: `Action bar page ${i + 1}`, hint: `Shows page ${i + 1} of the action bar.`, defaultSpec: { code: `Digit${i + 1}`, shift: true, display: `Shift+${i + 1}` } }))
)
/** The hotbar's slot keys, each using the slot it names while there is one. */
export function playSlotKeys(slotAt: (n: number) => unknown | null, use: (n: number) => void, when: () => boolean = () => true): KeyAction[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: playSlotKey(n), state: ANY_STATE, once: true, when: () => when() && Boolean(slotAt(n)), run: () => use(n) }))
}
export const PLAY_DEBUG_KEY = 'play.debug'
export const PLAY_CONFIRM_TARGETS_KEY = 'play.confirmTargets'
export const PLAY_CONTINUE_KEY = 'play.continueLatest'
registerKeybinds([
  { id: PLAY_DEBUG_KEY, group: 'play', label: 'Debug menu', hint: 'Opens or closes Play’s debug menu.', defaultSpec: keySpec('F9') },
  { id: PLAY_CONFIRM_TARGETS_KEY, group: 'play', label: 'Confirm targets', hint: 'Uses the ability on the targets picked.', defaultSpec: keySpec('Enter') },
  { id: PLAY_CONTINUE_KEY, group: 'play', label: 'Continue latest save', hint: 'On the Play launcher, starts the latest save.', defaultSpec: keySpec('Enter') }
])
export const PLAY_PARTY_KEY = 'play.party'
export const PLAY_FOCUS_KEYS = ['play.focus', 'play.focusHome']
registerKeybinds([
  { id: PLAY_PARTY_KEY, group: 'play', label: 'Party hub', hint: 'Opens or closes the party hub.', defaultSpec: keySpec('G') },
  { id: 'play.focus', group: 'play', label: 'Focus the camera', hint: 'Moves the camera to your character.', defaultSpec: keySpec('Space') },
  { id: 'play.focusHome', group: 'play', label: 'Focus the camera (second key)', hint: 'Also moves the camera to your character.', defaultSpec: keySpec('Home') }
])
