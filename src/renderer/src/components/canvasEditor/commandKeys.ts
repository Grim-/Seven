import { ANY_STATE, type KeyAction } from '../../store/keybinds'
import type { CanvasCommandDef } from './types'

/** An editor's commands that name a keybind, as key actions working while each command's `when` holds. */
export function commandKeys(commands: readonly CanvasCommandDef[] | undefined): KeyAction[] {
  return (commands ?? []).flatMap((c) => (c.keybind ? [{ id: c.keybind, state: ANY_STATE, when: c.when, run: c.run }] : []))
}
