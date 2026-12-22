import { create } from 'zustand'
import type { DialogueTree, DialogueNode, DialogueChoice } from '@shared/game/dialogue'
import type { PlacedRef } from '@shared/effects'
import { rollDie } from '@shared/storyRolls'
import { sendParleyToChat } from '../parleyBridge'
import { usePlayMode } from '../state/playModeStore'

export interface ActiveSpeechBubble {
  id: string
  sheet: string
  speakerName: string
  text: string
  expiresAt: number
  wide?: boolean
}

export interface NarrationLogEntry {
  id: string
  kind: 'dm' | 'npc' | 'player' | 'check'
  speaker: string
  text: string
  at: string
}

export interface DialogueState {
  conversationOpen: boolean
  activeTree: DialogueTree | null
  activeNode: DialogueNode | null
  speakerSheet: string | null
  /** The placed thing being talked to, if any. */
  speakerThing: PlacedRef | null
  speakerName: string | null
  /** Contextual decision choices pushed dynamically by the DM agent (`offer_choices` tool). Cleared on pick or reply. */
  dynamicChoices: DialogueChoice[]

  bubbles: Record<string, ActiveSpeechBubble>
  narrationLog: NarrationLogEntry[]
  playerChatLog: { id: string; speaker: string; text: string; kind: 'pc' | 'npc' | 'dm'; at: string }[]

  openConversation: (speakerSheet?: string | null, speakerName?: string | null) => void
  closeConversation: () => void
  setSpeaker: (speakerSheet: string | null, speakerName: string | null) => void
  setDynamicChoices: (choices: DialogueChoice[]) => void
  clearDynamicChoices: () => void
  say: (sheet: string, speakerName: string, text: string, wide?: boolean) => void
  dismissBubble: (sheet: string) => void
  addNarration: (kind: 'dm' | 'npc' | 'player' | 'check', speaker: string, text: string) => void
  addPlayerChat: (speaker: string, text: string, kind: 'pc' | 'npc' | 'dm') => void
  clearNarration: () => void

  startDialogue: (tree: DialogueTree, speakerName?: string) => void
  pickChoice: (choice: DialogueChoice, playerMod?: number, playerName?: string) => void
  closeDialogue: () => void
}

export const useDialogue = create<DialogueState>((set, get) => ({
  conversationOpen: false,
  activeTree: null,
  activeNode: null,
  speakerSheet: null,
  speakerThing: null,
  speakerName: null,
  dynamicChoices: [],
  bubbles: {},
  narrationLog: [],
  playerChatLog: [],

  openConversation: (speakerSheet, speakerName) => {
    set(() => ({
      conversationOpen: true,
      ...(speakerSheet !== undefined ? { speakerSheet } : {}),
      ...(speakerName !== undefined ? { speakerName } : {}),
      ...(speakerSheet !== undefined ? { activeTree: null, activeNode: null, speakerThing: null } : {})
    }))
    const mode = usePlayMode.getState().mode
    if (mode.kind === 'explore' || mode.kind === 'conversation' || mode.kind === 'storyboard') {
      usePlayMode.getState().enterConversation(
        speakerSheet !== undefined ? speakerSheet : get().speakerSheet,
        speakerName !== undefined ? speakerName : get().speakerName
      )
    }
  },

  closeConversation: () => {
    set({ conversationOpen: false })
    if (usePlayMode.getState().mode.kind === 'conversation') {
      usePlayMode.getState().setExplore()
    }
  },

  setSpeaker: (speakerSheet, speakerName) => {
    set({ speakerSheet, speakerName, speakerThing: null, activeTree: null, activeNode: null })
  },

  setDynamicChoices: (dynamicChoices) => set({ dynamicChoices }),
  clearDynamicChoices: () => set({ dynamicChoices: [] }),

  say: (sheet, speakerName, text, wide = false) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const id = crypto.randomUUID()
    const readDuration = Math.max(3500, trimmed.length * 45)
    const expiresAt = Date.now() + readDuration

    set((state) => ({
      bubbles: {
        ...state.bubbles,
        [sheet]: { id, sheet, speakerName, text: trimmed, expiresAt, wide }
      }
    }))

    get().addNarration('npc', speakerName, trimmed)
    get().addPlayerChat(speakerName, trimmed, 'npc')

    setTimeout(() => {
      const current = get().bubbles[sheet]
      if (current && current.id === id) {
        get().dismissBubble(sheet)
      }
    }, readDuration)
  },

  dismissBubble: (sheet) => {
    set((state) => {
      const { [sheet]: _removed, ...rest } = state.bubbles
      return { bubbles: rest }
    })
  },

  addNarration: (kind, speaker, text) => {
    const entry: NarrationLogEntry = {
      id: crypto.randomUUID(),
      kind,
      speaker,
      text,
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
    set((state) => ({
      narrationLog: [...state.narrationLog.slice(-40), entry]
    }))
  },

  addPlayerChat: (speaker, text, kind) => {
    set((state) => ({
      playerChatLog: [
        ...state.playerChatLog.slice(-40),
        {
          id: crypto.randomUUID(),
          speaker,
          text,
          kind,
          at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]
    }))
  },

  clearNarration: () => {
    set({ narrationLog: [] })
  },

  startDialogue: (tree, speakerName) => {
    const root = tree.nodes[tree.rootNodeId] ?? Object.values(tree.nodes)[0]
    if (!root) return
    const name = speakerName ?? root.speakerName ?? tree.title
    set({
      conversationOpen: true,
      activeTree: tree,
      activeNode: root,
      speakerSheet: tree.sheetId,
      speakerThing: tree.thing ?? null,
      speakerName: name
    })

    if (usePlayMode.getState().mode.kind === 'explore' || usePlayMode.getState().mode.kind === 'conversation') {
      usePlayMode.getState().enterConversation(tree.sheetId, name)
    }

    if (root.prompt.trim()) {
      get().say(tree.sheetId, name, root.prompt)
    }
  },

  pickChoice: (choice, playerMod = 0, playerName = 'You') => {
    const state = get()
    const tree = state.activeTree
    const speakerSheet = tree?.sheetId ?? state.speakerSheet
    const speakerName = state.speakerName ?? tree?.title ?? 'Narrator'

    get().addPlayerChat(playerName, choice.label, 'pc')
    set({ dynamicChoices: [] })

    if (choice.check) {
      const roll = rollDie(20)
      const total = roll + playerMod
      const dc = choice.check.dc
      const success = total >= dc
      const nextId = success ? choice.check.successNodeId : choice.check.failureNodeId

      const rollResultText = `[${choice.check.stat.toUpperCase()} CHECK] Rolled ${roll} + ${playerMod} = ${total} vs DC ${dc} : ${success ? 'SUCCESS' : 'FAILURE'}`
      get().addNarration('check', 'SYSTEM', rollResultText)

      sendParleyToChat({
        npcSheet: speakerSheet,
        thing: state.speakerThing,
        npcName: speakerName,
        said: choice.label,
        checkLine: rollResultText,
        outcome: {
          tone: success ? 'ok' : 'alert',
          label: success ? 'Success' : 'Failure',
          detail: `${total} vs DC ${dc}`
        }
      })

      const nextNode = tree && nextId ? tree.nodes[nextId] : null
      if (nextNode) {
        set({ activeNode: nextNode })
        if (nextNode.prompt.trim() && speakerSheet) get().say(speakerSheet, speakerName, nextNode.prompt)
      }
      return
    }

    if (tree && choice.nextNodeId && tree.nodes[choice.nextNodeId]) {
      const nextNode = tree.nodes[choice.nextNodeId]
      set({ activeNode: nextNode })
      if (nextNode.prompt.trim()) get().say(tree.sheetId, speakerName, nextNode.prompt)
      return
    }

    if (choice.action?.type === 'recruit' && speakerSheet) {
      void import('../state/gameStateStore').then(({ useGameState }) => {
        void useGameState.getState().parleyWithEnemy(speakerSheet, true)
      })
      get().closeDialogue()
      return
    }
    if (choice.action?.type === 'truce' && speakerSheet) {
      void import('../state/gameStateStore').then(({ useGameState }) => {
        void useGameState.getState().parleyWithEnemy(speakerSheet, false)
      })
      get().closeDialogue()
      return
    }
    if (choice.action?.type === 'exit') {
      get().closeDialogue()
      return
    }

    // Dynamic DM choice or custom freeform option without a tree node -> hand directly to DM
    sendParleyToChat({
      npcSheet: speakerSheet,
      thing: state.speakerThing,
      npcName: speakerName,
      said: choice.label
    })
  },

  closeDialogue: () => {
    set({
      conversationOpen: false,
      activeTree: null,
      activeNode: null,
      speakerSheet: null,
      speakerThing: null,
      speakerName: null,
      dynamicChoices: []
    })
    if (usePlayMode.getState().mode.kind === 'conversation') {
      usePlayMode.getState().setExplore()
    }
  }
}))
