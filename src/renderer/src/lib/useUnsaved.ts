import { useCallback, useEffect, useId, useRef } from 'react'
import { holdUnsaved, leaveKey, leaveWindow, type UnsavedWork } from '../store/unsaved'
import { useOptionalWindowId } from './window'

/** What an editor says of its unsaved changes; `where` is the window it is in unless it says otherwise. */
export type EditorWork = Omit<UnsavedWork, 'where'> & { where?: string | null }

export interface UnsavedHold {
  /** Says at once whether there is anything unsaved, for a step that goes on before the editor is drawn again. */
  hold: (unsaved: boolean) => void
  /** Goes on with `then` once the editor's changes are saved or let go, asking when there are any. */
  leave: (then: () => void) => void
}

/**
 * An editor's unsaved changes, for one that says itself when it has any (`hold`) without being drawn again.
 * `sharedKey` names them for code outside the editor (`leaveKey`).
 */
export function useUnsavedHold(work: EditorWork, sharedKey?: string): UnsavedHold {
  const ownKey = useId()
  const key = sharedKey ?? ownKey
  const window = useOptionalWindowId()
  const latest = useRef({ work, window })
  latest.current = { work, window }
  const open = useRef(false)
  const hold = useCallback(
    (unsaved: boolean) => {
      if (unsaved && !open.current) return
      holdUnsaved(
        key,
        unsaved
          ? {
              get name() {
                return latest.current.work.name
              },
              get where() {
                const { work, window } = latest.current
                return work.where === undefined ? window : work.where
              },
              get partOf() {
                return latest.current.work.partOf
              },
              save: () => latest.current.work.save(),
              discard: () => latest.current.work.discard()
            }
          : null
      )
    },
    [key]
  )
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
      holdUnsaved(key, null)
    }
  }, [key])
  const leave = useCallback((then: () => void) => leaveKey(key, then), [key])
  return { hold, leave }
}

/**
 * Has the user asked to save before this editor's changes are left: changing view, opening something else in its window
 * and quitting ask by themselves; its own Back, Close and switches go through the returned `leave`.
 */
export function useUnsaved({ unsaved, ...work }: EditorWork & { unsaved: boolean }, sharedKey?: string): UnsavedHold {
  const held = useUnsavedHold(work, sharedKey)
  const { hold } = held
  useEffect(() => hold(unsaved), [hold, unsaved])
  return held
}

/** For what hosts editors: goes on with `then` once nothing open in this window is unsaved, asking when something is. */
export function useLeaveWindow(): (then: () => void) => void {
  const window = useOptionalWindowId()
  return useCallback((then: () => void) => leaveWindow(window, then), [window])
}
