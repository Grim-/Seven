import { create } from 'zustand'
import type { StoryboardRunResult } from '@shared/game/storyboards'

export interface PlayHandoffRequest {
  worldId: string
  /** The board was already running in this world, so its save stays selected as-is. */
  keepSave?: boolean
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
