import { useEffect } from 'react'
import { useUnsavedHold, type EditorWork, type UnsavedHold } from '../../lib/useUnsaved'
import type { HeldDraft } from './useHeldDraft'

/**
 * Has the user asked to save a map before leaving it with unsaved changes; the map's own ways out go through the
 * returned function. It follows the draft's saving by itself, so painting never draws the studio again for it.
 */
export function useUnsavedMap<T>(saved: Pick<HeldDraft<T>, 'flush' | 'discard' | 'saving'>, work: Pick<EditorWork, 'name' | 'partOf'>, workKey?: string): UnsavedHold['leave'] {
  const { saving } = saved
  const { hold, leave } = useUnsavedHold(
    {
      ...work,
      save: async () => {
        await saved.flush()
        return saving.getState().status !== 'error'
      },
      discard: saved.discard
    },
    workKey
  )
  useEffect(() => {
    const tell = () => {
      const { status } = saving.getState()
      hold(status === 'unsaved' || status === 'error')
    }
    tell()
    return saving.subscribe(tell)
  }, [saving, hold])
  return leave
}
