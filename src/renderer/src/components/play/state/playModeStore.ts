import { create } from 'zustand'
import type { Storyboard } from '@shared/game/storyboards'
import type { StoryboardRunRef } from '@shared/game/storyboards/run'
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
  backdropImage?: string | null
  returnTo?: 'explore' | 'conversation'
}

export interface CommandTablePayload {
  title: string
  subtitle?: string
  factionId: string
  /** Lowest rank on the faction's ladder that can command; empty for any. */
  requiredRank: string
  backdropImage?: string | null
  returnTo?: 'explore' | 'place'
  returnPlaceKey?: string | null
}

export type PlayMode =
  | { kind: 'explore' }
  | { kind: 'place'; placeKey: string }
  | {
      kind: 'storyboard'
      storyboardId: string
      run?: StoryboardRunRef | null
      board?: Storyboard | null
      initialVars?: Record<string, string | number | boolean> | null
      onSaveBoard?: (next: Storyboard) => void
      /** Editor test runs: begin here instead of the entry node. */
      startNodeId?: string | null
      /** Editor test runs: drop any waiting run of this board and start fresh. */
      restart?: boolean
      /** Changes on every launch so testing again restarts a run already on screen. */
      launchKey?: number
    }
  | { kind: 'command_table'; table: CommandTablePayload }
  | { kind: 'battle'; battleId: string }
  | { kind: 'conversation'; speakerSheet: string | null; speakerName: string | null; returnTo?: 'explore' | 'shop' | 'place' }
  | { kind: 'shop'; shop: ShopModePayload }
  | { kind: 'meta'; eventId: string; sessionId: string | null }

export interface LootModalPayload {
  sourceKind: 'object' | 'npc'
  mapId?: string
  objectId?: string
  npcSheet?: string
  title?: string
}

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
  /** Where the rest is made, in the space on the stage; unset, where the leader stands. */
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
  lootModal: LootModalPayload | null
  savePickerOpen: boolean
  eventsDrawerOpen: boolean
  eventBanner: EventBannerPayload | null

  setExplore: () => void
  enterPlace: (placeKey: string) => void
  enterStoryboard: (
    storyboardId: string,
    opts?: {
      run?: StoryboardRunRef | null
      initialVars?: Record<string, string | number | boolean> | null
      /** Editor test run: fresh run of the saved board, optionally from a chosen node. */
      test?: { startNodeId?: string | null }
    }
  ) => void
  enterInlineStoryboard: (
    board: Storyboard,
    opts?: {
      run?: StoryboardRunRef | null
      initialVars?: Record<string, string | number | boolean> | null
      onSaveBoard?: (next: Storyboard) => void
    }
  ) => void
  enterCommandTable: (table: CommandTablePayload) => void
  enterBattle: (battleId: string) => void
  enterConversation: (speakerSheet: string | null, speakerName: string | null, returnTo?: 'explore' | 'shop' | 'place') => void
  enterShop: (shop: ShopModePayload) => void
  enterMeta: (eventId: string, sessionId?: string | null) => void

  openRestModal: (payload: RestModalPayload) => void
  closeRestModal: () => void
  openLorePlate: (payload: LorePlatePayload) => void
  closeLorePlate: () => void
  openLootModal: (payload: LootModalPayload) => void
  closeLootModal: () => void
  setSavePickerOpen: (open: boolean) => void
  setEventsDrawerOpen: (open: boolean) => void
  showEventBanner: (banner: EventBannerPayload | null) => void
}

export const usePlayMode = create<PlayModeStore>((set) => ({
  mode: { kind: 'explore' },
  restModal: null,
  lorePlate: null,
  lootModal: null,
  savePickerOpen: false,
  eventsDrawerOpen: false,
  eventBanner: null,

  setExplore: () => set({ mode: { kind: 'explore' } }),
  enterPlace: (placeKey) =>
    set({
      mode: { kind: 'place', placeKey },
      restModal: null,
      lorePlate: null,
      lootModal: null
    }),
  enterStoryboard: (storyboardId, opts) =>
    set({
      mode: {
        kind: 'storyboard',
        storyboardId,
        run: opts?.run ?? null,
        initialVars: opts?.initialVars ?? null,
        ...(opts?.test
          ? { startNodeId: opts.test.startNodeId ?? null, restart: true, launchKey: Date.now() }
          : {})
      },
      restModal: null,
      lorePlate: null,
      lootModal: null
    }),
  enterInlineStoryboard: (board, opts) =>
    set({
      mode: {
        kind: 'storyboard',
        storyboardId: board.id,
        run: opts?.run ?? null,
        board,
        initialVars: opts?.initialVars ?? null,
        onSaveBoard: opts?.onSaveBoard
      },
      restModal: null,
      lorePlate: null,
      lootModal: null
    }),
  enterCommandTable: (table) =>
    set({
      mode: { kind: 'command_table', table },
      restModal: null,
      lorePlate: null,
      lootModal: null
    }),
  enterBattle: (battleId) =>
    set({
      mode: { kind: 'battle', battleId },
      restModal: null,
      lorePlate: null,
      lootModal: null,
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
      lorePlate: null,
      lootModal: null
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
  openLootModal: (lootModal) => set({ lootModal }),
  closeLootModal: () => set({ lootModal: null }),
  setSavePickerOpen: (savePickerOpen) => set({ savePickerOpen }),
  setEventsDrawerOpen: (eventsDrawerOpen) => set({ eventsDrawerOpen }),
  showEventBanner: (eventBanner) => set({ eventBanner })
}))
