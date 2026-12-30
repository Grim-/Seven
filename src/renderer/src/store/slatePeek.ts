import { create } from 'zustand'

/** The slate being pointed at in the launcher, so the slate itself lights up too. */
export const useSlatePeek = create<{ id: string | null; peek: (id: string | null) => void }>((set) => ({
  id: null,
  peek: (id) => set({ id })
}))
