import { create } from 'zustand'
import { forgetStored, readStored, writeStored } from '../../../lib/stored'

export type PartyTravelMode = 'crest' | 'group'

export interface GameplaySettings {
  // Controls
  mouseMoveButton: 'right' | 'left'
  shiftForceMove: boolean
  interactionReachFt: number
  cameraFollow: boolean
  cameraFollowExplicit?: boolean
  /** How many map chunks around the view and the party are kept loaded. */
  chunkRing: number
  partyTravelMode: PartyTravelMode
  
  // Display
  ambientOpacity: number
  bubbleWideDefault: boolean
  showCombatQueue: boolean
  
  // Rules & Agent
  preferredDmAgentId: string | null
  autoPauseOnDialogue: boolean
  autoPauseOnCombat: boolean
  characterSheetGrounding: boolean
  aiTurnDelayMs: number

}

const DEFAULT_SETTINGS: GameplaySettings = {
  mouseMoveButton: 'right',
  shiftForceMove: true,
  interactionReachFt: 5,
  cameraFollow: false,
  cameraFollowExplicit: false,
  chunkRing: 1,
  partyTravelMode: 'crest',
  ambientOpacity: 35,
  bubbleWideDefault: false,
  showCombatQueue: true,
  preferredDmAgentId: null,
  autoPauseOnDialogue: true,
  autoPauseOnCombat: true,
  characterSheetGrounding: true,
  aiTurnDelayMs: 650
}

const STORAGE_KEY = 'seven.gameplaySettings'

function loadPersistedSettings(): GameplaySettings {
  const parsed = readStored<Partial<GameplaySettings> | null>(STORAGE_KEY, null)
  if (!parsed) return DEFAULT_SETTINGS
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    // Camera follow stays OFF unless the user explicitly enabled it
    cameraFollow: parsed.cameraFollowExplicit === true ? Boolean(parsed.cameraFollow) : false
  }
}

interface GameplaySettingsStore {
  settings: GameplaySettings
  update: (patch: Partial<GameplaySettings>) => void
  resetDefaults: () => void
}

export const useGameplaySettings = create<GameplaySettingsStore>((set) => ({
  settings: loadPersistedSettings(),
  update: (patch) =>
    set((state) => {
      const next = {
        ...state.settings,
        ...patch,
        ...(patch.cameraFollow !== undefined ? { cameraFollowExplicit: true } : {})
      }
      writeStored(STORAGE_KEY, next)
      return { settings: next }
    }),
  resetDefaults: () =>
    set(() => {
      forgetStored(STORAGE_KEY)
      return { settings: DEFAULT_SETTINGS }
    })
}))
