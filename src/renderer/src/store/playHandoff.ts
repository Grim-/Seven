import { create } from 'zustand'
import type { StoryboardRunResult } from '@shared/game/storyboards'

export interface PlayHandoffRequest {
  worldId: string
  placeKey?: string
  atmosphere?: StoryboardRunResult['atmosphere']
  openingPrompt?: string
  chronicle?: string[]
}

interface PlayHandoffState {
  pending: PlayHandoffRequest | null
  request: (handoff: PlayHandoffRequest) => void
  clear: () => void
}

export const usePlayHandoff = create<PlayHandoffState>((set) => ({
  pending: null,
  request: (pending) => set({ pending }),
  clear: () => set({ pending: null })
}))
