import type { WorldMutation } from '@shared/game/mutations'
import {
  buildActorStoryVars,
  interpolateStoryVars,
  nextNodeForPort,
  type Storyboard,
  type StoryboardRunResult,
  type StoryNode
} from '@shared/game/storyboards'
import { referencesIn } from '@shared/text'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { toast } from '../../../store/toasts'
import { getStoryNode } from './registry'
import type {
  BranchStatus,
  ChatContextState,
  ContinuationFrame,
  EngineSnapshot,
  ExecutionContext,
  HostState,
  MoodScopeState,
  StepControl
} from './types'
// Auto-discover every self-registering node module in ./nodes/
import.meta.glob('./nodes/**/*.{ts,tsx}', { eager: true })
const MAX_AUTO_STEPS = 80

export class StoryboardEngine {
  private host: HostState
  private board: Storyboard | null = null
  private currentNodeId: string | null = null
  private stepTick = 0
  private localFlags: Record<string, string | number | boolean>
  private activeMoodScope: MoodScopeState | null = null
  private activeWeather: string | null
  private chronicle: string[] = []
  private handedOff = false
  private stack: ContinuationFrame[] = []
  private shuffleBags: Record<string, string[]> = {}
  private autoSteps = 0
  private chatContext: ChatContextState = { attachRefs: [], directorNotes: [] }
  private referencedRefs = new Set<string>()
  private latestAtmosphere: StoryboardRunResult['atmosphere'] = undefined
  private activeSessionId: string | null
  private disposed = false
  private runGen = 0
  private listeners = new Set<() => void>()
  private snapshot: EngineSnapshot

  constructor(host: HostState, initialVars: Record<string, string | number | boolean> | null) {
    this.host = host
    this.localFlags = { ...(initialVars ?? {}) }
    this.activeWeather = host.save?.atmosphere?.weather ?? null
    this.activeSessionId = host.sessionId ?? null
    this.snapshot = this.buildSnapshot()
  }

  get liveSessionId(): string | null {
    return this.activeSessionId ?? this.host.sessionId ?? null
  }

  get activeAgentId(): string | undefined {
    return this.chatContext.agentId
  }

  setLiveSessionId = (sessionId: string | null): void => {
    this.activeSessionId = sessionId
  }

  get effectiveWorld(): string {
    if (this.board?.targetWorldMode === 'specific' && this.board.targetWorldId?.trim()) {
      return this.board.targetWorldId.trim()
    }
    return this.host.world.trim()
  }

  get isStandalone(): boolean {
    return !this.effectiveWorld
  }

  updateHost(nextHost: HostState): void {
    this.host = nextHost
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): EngineSnapshot => this.snapshot

  dispose(): void {
    this.disposed = true
    this.runGen += 1
    this.listeners.clear()
  }

  async start(): Promise<void> {
    const gen = ++this.runGen
    try {
      const loaded = this.host.board
        ? this.host.board
        : await engine('storyboards.get', { world: this.host.world, id: this.host.storyboardId })
      if (this.disposed || this.runGen !== gen) return
      if (!loaded || !loaded.nodes.length) {
        this.host.onFinish()
        return
      }
      this.board = loaded
      this.currentNodeId = loaded.entryNodeId || loaded.nodes[0].id
      this.stepTick = 1
      this.runLoop()
    } catch (err) {
      if (this.disposed || this.runGen !== gen) return
      failed('Could not load storyboard')(err)
      this.host.onFinish()
    }
  }

  getMergedFlags = (): Record<string, string | number | boolean> => {
    const raw = {
      ...(this.host.save?.flags ?? {}),
      ...this.localFlags
    }
    const actorVars = buildActorStoryVars({
      playerSheet: this.host.playerSheet,
      party: this.host.save?.party,
      flags: raw
    })
    return { ...actorVars, ...raw }
  }

  setFlagValue = (key: string, value: string | number | boolean | null): void => {
    const next = { ...this.localFlags }
    if (value === null) delete next[key]
    else next[key] = value
    this.localFlags = next
    if (!this.isStandalone && key) {
      const mut: WorldMutation = value === null ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value }
      void engine('worlds.applyMutations', {
        world: this.effectiveWorld,
        mutations: [mut],
        actorSheet: this.host.playerSheet
      }).catch(noteFailure('storyboard', `Could not update flag "${key}"`))
    }
    this.emit()
  }

  addEntityRef = (rawRef: string): void => {
    const clean = rawRef.trim()
    if (!clean || !clean.startsWith('@')) return
    this.referencedRefs.add(clean)
  }

  private harvestTextRefs(text?: string | null): void {
    if (!text) return
    for (const r of referencesIn(text)) {
      this.referencedRefs.add(`@${r.kind}:${r.ref}`)
    }
  }

  private harvestNodeRefs(node: StoryNode): void {
    const d = node.data
    const addTyped = (kind: string, id?: string) => {
      const clean = id?.trim()
      if (!clean || clean.startsWith('{{')) return
      if (clean.startsWith('@')) {
        if (clean.includes(':')) this.referencedRefs.add(clean)
        return
      }
      this.referencedRefs.add(`@${kind}:${clean}`)
    }
    addTyped('sheet', d.speakerSheet)
    addTyped('sheet', d.speakerRef)
    addTyped('sheet', d.actorRef)
    addTyped('place', d.placeKey)
    addTyped('region', d.regionKey)
    addTyped('item', d.itemId)
    addTyped('faction', d.factionId)
    addTyped('monster', d.monsterId)
    addTyped('world', d.targetWorldId)
    for (const c of d.cast ?? []) addTyped('sheet', c.sheetId)
    for (const l of d.lines ?? []) {
      addTyped('sheet', l.speakerSheet)
      this.harvestTextRefs(l.text)
    }
    for (const m of d.mutations ?? []) {
      if ('npcId' in m && m.npcId) addTyped('sheet', m.npcId)
      if ('placeKey' in m && m.placeKey) addTyped('place', m.placeKey)
      if ('regionKey' in m && m.regionKey) addTyped('region', m.regionKey)
      if ('factionId' in m && m.factionId) addTyped('faction', m.factionId)
      if ('itemId' in m && m.itemId) addTyped('item', m.itemId)
    }
    this.harvestTextRefs(d.text)
    this.harvestTextRefs(d.caption)
    this.harvestTextRefs(d.openingPrompt)
    this.harvestTextRefs(d.directorNote)
    this.harvestTextRefs(d.boardMessage)
  }

  recordBeat = (line: string): void => {
    const clean = line.trim()
    if (clean) {
      this.harvestTextRefs(clean)
      this.chronicle.push(clean)
    }
  }

  advanceFromStage = (fromNode: StoryNode, portId: string, branchStatus: BranchStatus = 'pass'): void => {
    if (this.disposed || !this.board) return
    if (this.advancePort(fromNode, portId, branchStatus)) this.runLoop()
  }

  patchNodeImage = (nodeId: string, assetId: string): void => {
    if (!this.board) return
    const nextBoard: Storyboard = {
      ...this.board,
      nodes: this.board.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, image: assetId } } : n))
    }
    this.board = nextBoard
    this.emit()
    if (this.host.board) {
      this.host.onSaveBoard?.(nextBoard)
      return
    }
    void engine('storyboards.save', { world: this.host.world, storyboard: nextBoard, previousId: nextBoard.id }).catch(
      failed('Could not save scroll illustration')
    )
  }

  handleExit = (): void => {
    if (this.host.onCancel) {
      this.host.onCancel()
      return
    }
    this.host.onFinish()
  }

  /**
   * Records the run against the save and only then lets go. A board that hands back into Play View
   * would otherwise re-trigger itself off a save that had not heard about it yet.
   */
  private markCompleted(): Promise<void> {
    if (this.isStandalone || this.host.board || !this.host.storyboardId) return Promise.resolve()
    return engine('storyboards.markCompleted', { world: this.host.world, id: this.host.storyboardId })
      .then(() => undefined)
      .catch(noteFailure('storyboard', 'Could not mark storyboard completed'))
  }

  completeAndExit = (): void => {
    if ((this.host.onComplete || this.host.onChatHandoff) && !this.handedOff) {
      this.fireChatHandoff()
      return
    }
    void this.markCompleted().then(() => this.host.onFinish())
  }

  completeForHandoff = (): void => {
    this.handedOff = true
    void this.markCompleted()
  }

  fireChatHandoff = (node?: StoryNode): void => {
    if (this.handedOff) return
    this.handedOff = true
    const vars = this.getMergedFlags()
    const ctx = this.chatContext
    let deliver: (() => void) | null = null
    if (this.board) {
      const rawPrompt = node?.data.openingPrompt ? interpolateStoryVars(node.data.openingPrompt, vars) : undefined
      const mergedAttachRefs = [...new Set([...ctx.attachRefs, ...this.referencedRefs])]
      const chronicleWithLinks = [...this.chronicle]
      if (mergedAttachRefs.length) {
        const joinedChronicle = chronicleWithLinks.join('\n')
        const missingLinks = mergedAttachRefs.filter((ref) => !joinedChronicle.includes(ref))
        if (missingLinks.length) {
          chronicleWithLinks.push(`**Referenced Entities:** ${missingLinks.join(' ')}`)
        }
      }
      const rawPlayerSheet = node?.data.playerSheetRef
        ? interpolateStoryVars(node.data.playerSheetRef, vars).trim().replace(/^@sheet:/i, '')
        : ''
      const rawAgentSheet = node?.data.agentSheetRef
        ? interpolateStoryVars(node.data.agentSheetRef, vars).trim().replace(/^@sheet:/i, '')
        : ''
      const result: StoryboardRunResult = {
        storyboardId: this.board.id,
        title: this.board.title,
        chronicle: chronicleWithLinks,
        vars: { ...this.localFlags },
        directive: rawPrompt,
        includeChronicle: node?.data.includeChronicle !== false,
        agentId: node?.data.agentId || ctx.agentId || undefined,
        style: ctx.style || undefined,
        attachRefs: mergedAttachRefs.length ? mergedAttachRefs : undefined,
        directorNotes: ctx.directorNotes.length ? [...ctx.directorNotes] : undefined,
        ...(this.liveSessionId ? { sessionId: this.liveSessionId } : {}),
        ...(node?.data.newSession !== undefined ? { newSession: node.data.newSession } : {}),
        ...(node?.data.targetView ? { targetView: node.data.targetView } : {}),
        ...(node?.data.targetWorldId || this.effectiveWorld ? { targetWorldId: node?.data.targetWorldId || this.effectiveWorld } : {}),
        ...(node?.data.placeKey ? { targetPlaceKey: node.data.placeKey } : {}),
        ...(node?.data.playHandoffMode ? { playHandoffMode: node.data.playHandoffMode } : {}),
        ...(node?.data.userCharacterMode ? { userCharacterMode: node.data.userCharacterMode } : {}),
        ...(rawPlayerSheet ? { playerSheetId: rawPlayerSheet } : {}),
        ...(node?.data.agentCharacterMode ? { agentCharacterMode: node.data.agentCharacterMode } : {}),
        ...(rawAgentSheet ? { agentSheetId: rawAgentSheet } : {}),
        ...(node?.data.handoffSendMode ? { handoffSendMode: node.data.handoffSendMode } : {}),
        ...(this.latestAtmosphere ? { atmosphere: { ...this.latestAtmosphere } } : {})
      }
      deliver = () => {
        this.host.onComplete?.(result)
        this.host.onChatHandoff?.({
          title: result.title,
          agentId: result.agentId,
          style: result.style,
          attachRefs: result.attachRefs,
          directorNotes: result.directorNotes,
          openingPrompt: result.directive,
          chronicle: result.chronicle,
          includeChronicle: result.includeChronicle,
          newSession: node?.data.newSession !== false
        })
      }
    }
    void this.markCompleted().then(() => {
      deliver?.()
      this.host.onFinish()
    })
  }

  // ── Core VM loop ──

  private getCurrentNode(): StoryNode | null {
    if (!this.board || !this.currentNodeId) return null
    return this.board.nodes.find((n) => n.id === this.currentNodeId) ?? null
  }

  private runLoop(): void {
    const gen = ++this.runGen

    while (!this.disposed && this.runGen === gen) {
      const node = this.getCurrentNode()
      if (!this.board || !node) {
        this.emit()
        return
      }
      this.harvestNodeRefs(node)

      const def = getStoryNode(node.kind)
      if (!def || def.Stage) {
        this.autoSteps = 0
        this.emit()
        return
      }

      if (!def.execute) {
        this.emit()
        return
      }

      this.autoSteps += 1
      if (this.autoSteps > MAX_AUTO_STEPS) {
        toast.error('Storyboard Loop Stopped', `Exceeded ${MAX_AUTO_STEPS} chained logic steps without a pause.`)
        this.completeAndExit()
        return
      }

      let continueLoop = false
      const step: StepControl = {
        advance: (port, status = 'pass') => {
          continueLoop = this.advancePort(node, port, status)
        },
        goto: (nodeId) => {
          this.gotoNode(nodeId)
          continueLoop = true
        },
        unwind: (status) => {
          if (this.unwindStack(status)) {
            continueLoop = true
          } else {
            this.fireChatHandoff(node)
            continueLoop = false
          }
        },
        halt: () => {
          continueLoop = false
        }
      }

      const result = def.execute(node, this.createContext(), step)
      if (result instanceof Promise) {
        void result
          .then(() => {
            if (this.disposed || this.runGen !== gen) return
            if (continueLoop) this.runLoop()
          })
          .catch((err) => {
            noteFailure('storyboard', `Storyboard node "${node.title}" failed`)(err)
            if (this.disposed || this.runGen !== gen) return
            if (this.advancePort(node, 'next', 'fail')) this.runLoop()
          })
        return
      }

      if (!continueLoop) return
    }
  }

  private advancePort(fromNode: StoryNode, portId: string, branchStatus: BranchStatus = 'pass'): boolean {
    if (!this.board) return false
    const next = nextNodeForPort(this.board, fromNode.id, portId)
    if (next) {
      this.gotoNode(next.id)
      return true
    }
    if (this.unwindStack(branchStatus)) return true
    this.completeAndExit()
    return false
  }

  private unwindStack(initialStatus: BranchStatus): boolean {
    let status: BranchStatus = initialStatus

    while (this.stack.length > 0 && this.board) {
      const frame = this.stack.pop()!
      const jumped = frame.unwind(status, this.createContext(), {
        goto: (nodeId) => {
          this.gotoNode(nodeId)
          return true
        },
        passStatus: (nextStatus) => {
          status = nextStatus
          return false
        }
      })
      if (jumped) return true
    }

    return false
  }

  private gotoNode(nextId: string): void {
    this.currentNodeId = nextId
    this.stepTick += 1
  }

  private createContext(): ExecutionContext {
    const self = this
    return {
      get host() {
        return self.host
      },
      get effectiveWorld() {
        return self.effectiveWorld
      },
      get isStandalone() {
        return self.isStandalone
      },
      get board() {
        return self.board!
      },
      get stack() {
        return self.stack
      },
      get shuffleBags() {
        return self.shuffleBags
      },
      get chatContext() {
        return self.chatContext
      },
      get activeMoodScope() {
        return self.activeMoodScope
      },
      get activeWeather() {
        return self.activeWeather
      },
      get latestAtmosphere() {
        return self.latestAtmosphere
      },
      set latestAtmosphere(val) {
        self.latestAtmosphere = val
      },
      getMergedFlags: () => self.getMergedFlags(),
      getLocalFlags: () => self.localFlags,
      replaceLocalFlags: (next) => {
        self.localFlags = next
      },
      setFlagValue: (key, value) => self.setFlagValue(key, value),
      setBoard: (next) => {
        self.board = next
      },
      setActiveMoodScope: (next) => {
        self.activeMoodScope = next
      },
      setActiveWeather: (next) => {
        self.activeWeather = next
      },
      recordBeat: (line) => self.recordBeat(line),
      addEntityRef: (ref) => self.addEntityRef(ref),
      fireChatHandoff: (node) => self.fireChatHandoff(node),
      completeAndExit: () => self.completeAndExit(),
      completeForHandoff: () => self.completeForHandoff(),
      runSideEffect: async (node) => {
        const def = getStoryNode(node.kind)
        if (!def?.runEffect) return
        try {
          await def.runEffect(node, self.createContext())
        } catch (err) {
          noteFailure('storyboard', `Storyboard effect "${node.title}" failed`)(err)
        }
      }
    }
  }

  private buildSnapshot(): EngineSnapshot {
    return {
      board: this.board,
      currentNode: this.getCurrentNode(),
      stepTick: this.stepTick,
      localFlags: this.localFlags,
      activeMoodScope: this.activeMoodScope,
      activeWeather: this.activeWeather
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot()
    for (const listener of this.listeners) listener()
  }
}
