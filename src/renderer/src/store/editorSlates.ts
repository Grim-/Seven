import { create } from 'zustand'

/**
 * Screen slates opened to edit a field. The field itself stays where it was rendered and is drawn into
 * its slate's mount, so it keeps its context and callbacks; a slate nobody claims (one remembered from
 * an earlier run) closes itself.
 */
interface EditorSlateState {
  claimed: Record<string, true>
  mounts: Record<string, HTMLElement>
  claim: (id: string) => void
  release: (id: string) => void
  mount: (id: string, el: HTMLElement | null) => void
}

const without = <T>(map: Record<string, T>, id: string): Record<string, T> => {
  if (!(id in map)) return map
  const next = { ...map }
  delete next[id]
  return next
}

export const useEditorSlates = create<EditorSlateState>((set) => ({
  claimed: {},
  mounts: {},
  claim: (id) => set((s) => ({ claimed: { ...s.claimed, [id]: true } })),
  release: (id) => set((s) => ({ claimed: without(s.claimed, id), mounts: without(s.mounts, id) })),
  mount: (id, el) =>
    set((s) => {
      if (el) return s.mounts[id] === el ? s : { mounts: { ...s.mounts, [id]: el } }
      return { mounts: without(s.mounts, id) }
    })
}))
