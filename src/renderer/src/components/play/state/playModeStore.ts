import { create } from 'zustand'
import type { Point } from '@shared/shapes'

export interface ShopModePayload {
  shopKey: string
  merchantSheet: string | null
  title: string
  tableId: string
  staticStock?: string[]
  buyRate: number
  sellRate: number
  intro?: string
  returnTo?: 'explore' | 'conversation'
}

export type PlayMode =
  | { kind: 'explore' }
  | { kind: 'battle'; battleId: string }
  | { kind: 'conversation'; speakerSheet: string | null; speakerName: string | null; returnTo?: 'explore' | 'shop' }
  | { kind: 'shop'; shop: ShopModePayload }
  | { kind: 'meta'; eventId: string; sessionId: string | null }

export interface RestModalPayload {
  label: string
  allowShort: boolean
  allowLong: boolean
  costGold: number
  setsRespawn: boolean
  wellRestedBuff: string
  safe: boolean
  map?: string
  placeKey?: string | null
  at?: Point
}

export interface LorePlatePayload {
  title: string
  subtitle?: string | null
  image?: string | null
  markdown: string
  entryKind?: string
  entryId?: string
}

export interface EventBannerPayload {
  eventId: string
  title: string
  premise?: string
  isAmbush?: boolean
}

interface PlayModeStore {
  mode: PlayMode
  restModal: RestModalPayload | null
  lorePlate: LorePlatePayload | null
  savePickerOpen: boolean
  eventsDrawerOpen: boolean
  eventBanner: EventBannerPayload | null

  setExplore: () => void
  enterBattle: (battleId: string) => void
  enterConversation: (speakerSheet: string | null, speakerName: string | null, returnTo?: 'explore' | 'shop') => void
  enterShop: (shop: ShopModePayload) => void
  enterMeta: (eventId: string, sessionId?: string | null) => void

  openRestModal: (payload: RestModalPayload) => void
  closeRestModal: () => void
  openLorePlate: (payload: LorePlatePayload) => void
  closeLorePlate: () => void
  setSavePickerOpen: (open: boolean) => void
  setEventsDrawerOpen: (open: boolean) => void
  showEventBanner: (banner: EventBannerPayload | null) => void
}

export const usePlayMode = create<PlayModeStore>((set) => ({
  mode: { kind: 'explore' },
  restModal: null,
  lorePlate: null,
  savePickerOpen: false,
  eventsDrawerOpen: false,
  eventBanner: null,

  setExplore: () => set({ mode: { kind: 'explore' } }),
  enterBattle: (battleId) =>
    set({
      mode: { kind: 'battle', battleId },
      restModal: null,
      lorePlate: null,
      savePickerOpen: false
    }),
  enterConversation: (speakerSheet, speakerName, returnTo = 'explore') =>
    set({
      mode: { kind: 'conversation', speakerSheet, speakerName, returnTo }
    }),
  enterShop: (shop) =>
    set({
      mode: { kind: 'shop', shop },
      restModal: null,
      lorePlate: null
    }),
  enterMeta: (eventId, sessionId = null) =>
    set({
      mode: { kind: 'meta', eventId, sessionId },
      eventsDrawerOpen: false,
      eventBanner: null
    }),

  openRestModal: (restModal) => set({ restModal }),
  closeRestModal: () => set({ restModal: null }),
  openLorePlate: (lorePlate) => set({ lorePlate }),
  closeLorePlate: () => set({ lorePlate: null }),
  setSavePickerOpen: (savePickerOpen) => set({ savePickerOpen }),
  setEventsDrawerOpen: (eventsDrawerOpen) => set({ eventsDrawerOpen }),
  showEventBanner: (eventBanner) => set({ eventBanner })
}))
