import type { WorldMutation } from '@shared/game/mutations'
import {
  interpolateStoryVars,
  nextNodeForPort,
  type Storyboard,
  type StoryboardRunResult,
  type StoryNode
} from '@shared/game/storyboards'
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
  private latestAtmosphere: StoryboardRunResult['atmosphere'] = undefined
  private disposed = false
  private runGen = 0
  private listeners = new Set<() => void>()
  private snapshot: EngineSnapshot

  constructor(host: HostState, initialVars: Record<string, string | number | boolean> | null) {
    this.host = host
    this.localFlags = { ...(initialVars ?? {}) }
    this.activeWeather = host.save?.atmosphere?.weather ?? null
    this.snapshot = this.buildSnapshot()
  }

  get isStandalone(): boolean {
    return !this.host.world.trim()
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
      const loaded = await engine('storyboards.get', { world: this.host.world, id: this.host.storyboardId })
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

  getMergedFlags = (): Record<string, string | number | boolean> => ({
    ...(this.host.save?.flags ?? {}),
    ...this.localFlags
  })

  setFlagValue = (key: string, value: string | number | boolean | null): void => {
    const next = { ...this.localFlags }
    if (value === null) delete next[key]
    else next[key] = value
    this.localFlags = next
    if (!this.isStandalone && key) {
      const mut: WorldMutation = value === null ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value }
      void engine('worlds.applyMutations', {
        world: this.host.world,
        mutations: [mut],
        actorSheet: this.host.playerSheet
      }).catch(noteFailure('storyboard', `Could not update flag "${key}"`))
    }
    this.emit()
  }

  recordBeat = (line: string): void => {
    const clean = line.trim()
    if (clean) this.chronicle.push(clean)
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
    if (this.isStandalone) return Promise.resolve()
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

  fireChatHandoff = (node?: StoryNode): void => {
    if (this.handedOff) return
    this.handedOff = true
    const vars = this.getMergedFlags()
    const ctx = this.chatContext
    let deliver: (() => void) | null = null
    if (this.board) {
      const rawPrompt = node?.data.openingPrompt ? interpolateStoryVars(node.data.openingPrompt, vars) : undefined
      const result: StoryboardRunResult = {
        storyboardId: this.board.id,
        title: this.board.title,
        chronicle: [...this.chronicle],
        vars: { ...this.localFlags },
        directive: rawPrompt,
        includeChronicle: node?.data.includeChronicle !== false,
        agentId: node?.data.agentId || ctx.agentId || undefined,
        style: ctx.style || undefined,
        attachRefs: ctx.attachRefs.length ? [...ctx.attachRefs] : undefined,
        directorNotes: ctx.directorNotes.length ? [...ctx.directorNotes] : undefined,
        ...(node?.data.newSession !== undefined ? { newSession: node.data.newSession } : {}),
        ...(node?.data.targetView ? { targetView: node.data.targetView } : {}),
        ...(node?.data.targetWorldId || this.host.world ? { targetWorldId: node?.data.targetWorldId || this.host.world } : {}),
        ...(node?.data.placeKey ? { targetPlaceKey: node.data.placeKey } : {}),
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
      fireChatHandoff: (node) => self.fireChatHandoff(node),
      completeAndExit: () => self.completeAndExit(),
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
