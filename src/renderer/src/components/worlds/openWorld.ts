import { create } from 'zustand'

interface OpenWorldState {
  ref: { id: string; title: string } | null
  setOpenWorld: (ref: { id: string; title: string } | null) => void
}

export const useOpenWorld = create<OpenWorldState>((set) => ({
  ref: null,
  setOpenWorld: (ref) => set({ ref })
}))
