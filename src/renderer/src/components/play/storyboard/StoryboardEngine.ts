import {
  type Storyboard,
  type StoryboardRunResult,
  type StoryNode
} from '@shared/game/storyboards'
import type { RunValue, StoryboardRunOutcome, StoryboardRunRef, StoryboardRunState } from '@shared/game/storyboards/run'
import { engine, on } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { noteFailure } from '../../../store/problems'
import { playRunCue } from './cues/registry'
import type { BranchStatus, EngineSnapshot, HostState } from './types'
// Auto-discover every self-registering node module in ./nodes/ and cue module in ./cues/
import.meta.glob('./nodes/**/*.{ts,tsx}', { eager: true })
import.meta.glob('./cues/**/*.ts', { eager: true })

const EMPTY_SNAPSHOT: EngineSnapshot = {
  runRef: null,
  board: null,
  currentNode: null,
  stepTick: 0,
  localFlags: {},
  activeMoodScope: null,
  activeWeather: null
}

/**
 * A screen's end of a storyboard run. The run itself lives in the engine; this keeps the stage
 * components' surface exactly as it was, applies their changes here first so they stay instant,
 * and plays whatever the run asked a screen to show.
 */
export class StoryboardEngine {
  private host: HostState
  private readonly initialVars: Record<string, RunValue>
  private ref: StoryboardRunRef | null = null
  private run: StoryboardRunState | null = null
  private snapshot: EngineSnapshot = EMPTY_SNAPSHOT
  private listeners = new Set<() => void>()
  private unsubscribes: (() => void)[] = []
  private playedCues = new Set<string>()
  private sessionId: string | null
  private disposed = false
  private finished = false
  private handedOff = false
  private pendingAnswer = false

  constructor(host: HostState, initialVars: Record<string, RunValue> | null) {
    this.host = host
    this.initialVars = { ...(initialVars ?? {}) }
    this.sessionId = host.sessionId ?? null
  }

  get liveSessionId(): string | null {
    return this.run?.sessionId ?? this.sessionId ?? this.host.sessionId ?? null
  }

  get activeAgentId(): string | undefined {
    return this.run?.chatContext.agentId
  }

  setLiveSessionId = (sessionId: string | null): void => {
    this.sessionId = sessionId
    if (this.run) this.run = { ...this.run, sessionId }
    if (!this.ref) return
    void engine('storyboards.runs.setSession', { run: this.ref, sessionId }).catch(
      noteFailure('storyboard', 'Could not attach the chat session to this storyboard')
    )
  }

  get effectiveWorld(): string {
    const board = this.run?.board
    if (board?.targetWorldMode === 'specific' && board.targetWorldId?.trim()) return board.targetWorldId.trim()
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
    for (const off of this.unsubscribes) off()
    this.unsubscribes = []
    this.listeners.clear()
  }

  /** Attaches to the run the host named, or starts one for this board. */
  async start(): Promise<void> {
    this.unsubscribes.push(
      on('storyboards.runChanged', ({ run }) => {
        if (run.id === this.ref?.id) this.take(run)
      }),
      on('storyboards.runEnded', ({ run, result }) => {
        if (run.id === this.ref?.id) this.end(run, result)
      })
    )
    try {
      if (this.host.run) {
        const run = await engine('storyboards.runs.get', { run: this.host.run })
        if (this.disposed) return
        if (!run) {
          this.host.onFinish()
          return
        }
        this.ref = { id: run.id, saveId: run.saveId }
        this.take(run)
        return
      }
      const outcome = await engine('storyboards.runs.start', {
        world: this.host.world,
        ...(this.host.board ? { board: this.host.board } : { storyboardId: this.host.storyboardId }),
        caller: { kind: 'screen' },
        sessionId: this.sessionId,
        initialVars: this.initialVars,
        adopt: true,
        ...(this.host.startNodeId ? { startNodeId: this.host.startNodeId } : {}),
        ...(this.host.restart ? { restart: true } : {})
      })
      if (this.disposed) return
      this.ref = { id: outcome.run.id, saveId: outcome.run.saveId }
      this.settle(outcome)
    } catch (err) {
      if (this.disposed) return
      failed('Could not start storyboard')(err)
      this.host.onFinish()
    }
  }

  private settle(outcome: StoryboardRunOutcome): void {
    this.take(outcome.run)
    if (outcome.result || outcome.run.status === 'done' || outcome.run.status === 'cancelled') {
      this.end(outcome.run, outcome.result)
    }
  }

  private take(run: StoryboardRunState): void {
    if (this.disposed) return
    this.run = run
    this.emit()
    void this.playCues(run)
  }

  /** Plays what the run asked a screen to show, in the order it asked, then clears them. */
  private async playCues(run: StoryboardRunState): Promise<void> {
    const fresh = run.cues.filter((cue) => !this.playedCues.has(cue.id))
    if (!fresh.length) return
    for (const cue of fresh) this.playedCues.add(cue.id)
    const ctx = { world: this.effectiveWorld, title: run.root.title }
    for (const cue of fresh) await playRunCue(cue, ctx)
    if (this.disposed || !this.ref || run.status !== 'waiting') return
    await engine('storyboards.runs.ackCues', { run: this.ref, cueIds: fresh.map((cue) => cue.id) }).catch(
      noteFailure('storyboard', 'Could not clear what this storyboard already showed')
    )
  }

  setFlagValue = (key: string, value: RunValue | null): void => {
    if (!key || !this.run || !this.ref) return
    const vars = { ...this.run.vars }
    if (value === null) delete vars[key]
    else vars[key] = value
    this.run = { ...this.run, vars }
    this.emit()
    void engine('storyboards.runs.setVar', { run: this.ref, key, value }).catch(
      noteFailure('storyboard', `Could not update flag "${key}"`)
    )
  }

  addEntityRef = (rawRef: string): void => {
    const clean = rawRef.trim()
    if (!clean.startsWith('@') || !this.run || !this.ref) return
    if (this.run.refs.includes(clean)) return
    this.run = { ...this.run, refs: [...this.run.refs, clean] }
    void engine('storyboards.runs.addRef', { run: this.ref, entity: clean }).catch(
      noteFailure('storyboard', 'Could not note a referenced entity')
    )
  }

  recordBeat = (line: string): void => {
    const clean = line.trim()
    if (!clean || !this.run || !this.ref) return
    this.run = { ...this.run, chronicle: [...this.run.chronicle, clean] }
    void engine('storyboards.runs.beat', { run: this.ref, line: clean }).catch(
      noteFailure('storyboard', 'Could not record a story beat')
    )
  }

  advanceFromStage = (_fromNode: StoryNode, portId: string, branchStatus: BranchStatus = 'pass'): void => {
    if (!this.ref || this.finished || this.pendingAnswer) return
    this.pendingAnswer = true
    void engine('storyboards.runs.resume', { run: this.ref, port: portId, status: branchStatus })
      .then((outcome) => {
        this.pendingAnswer = false
        if (!this.disposed) this.settle(outcome)
      })
      .catch((err: unknown) => {
        this.pendingAnswer = false
        noteFailure('storyboard', 'Could not continue the storyboard')(err)
      })
  }

  patchNodeImage = (nodeId: string, assetId: string): void => {
    const board = this.run?.board
    if (!board || !this.run) return
    const nextBoard: Storyboard = {
      ...board,
      nodes: board.nodes.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, image: assetId } } : n))
    }
    this.run = { ...this.run, board: nextBoard }
    this.emit()
    if (this.ref) {
      void engine('storyboards.runs.patchImage', { run: this.ref, nodeId, assetId }).catch(
        noteFailure('storyboard', 'Could not show the new illustration')
      )
    }
    if (this.host.board) {
      this.host.onSaveBoard?.(nextBoard)
      return
    }
    void engine('storyboards.save', { world: this.host.world, storyboard: nextBoard, previousId: nextBoard.id }).catch(
      failed('Could not save scroll illustration')
    )
  }

  handleExit = (): void => {
    if (this.ref && !this.finished) {
      void engine('storyboards.runs.cancel', { run: this.ref }).catch(
        noteFailure('storyboard', 'Could not stop the storyboard run')
      )
    }
    this.finished = true
    if (this.host.onCancel) {
      this.host.onCancel()
      return
    }
    this.host.onFinish()
  }

  /** Leaves the screen but keeps the run waiting where it is, to be resumed later from the Runs widget. */
  pause = (): void => {
    if (this.finished) return
    this.finished = true
    this.host.onFinish()
  }

  completeAndExit = (): void => {
    void this.finishHere(false)
  }

  /** Ends the run without letting go of the screen, for stages that walk straight into Shop, Dialogue or another board. */
  completeForHandoff = (): void => {
    void this.finishHere(true)
  }

  private async finishHere(keepScreen: boolean): Promise<void> {
    if (!this.ref || this.finished) return
    this.handedOff = keepScreen
    try {
      const outcome = await engine('storyboards.runs.finishHere', { run: this.ref })
      this.end(outcome.run, outcome.result)
    } catch (err) {
      noteFailure('storyboard', 'Could not finish the storyboard')(err)
      if (!keepScreen) this.host.onFinish()
    }
  }

  /** Hands the result to whoever opened this screen, exactly where the run's output node said. */
  private end(run: StoryboardRunState, result: StoryboardRunResult | null): void {
    if (this.finished) return
    this.finished = true
    this.run = run
    this.emit()
    void this.playCues(run)
    if (result) {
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
        newSession: result.newSession !== false
      })
    }
    if (!this.handedOff) this.host.onFinish()
  }

  private emit(): void {
    const run = this.run
    this.snapshot = run
      ? {
          runRef: this.ref,
          board: run.board,
          currentNode: run.board.nodes.find((n) => n.id === run.nodeId) ?? null,
          stepTick: run.stepTick,
          localFlags: run.vars,
          activeMoodScope: run.mood,
          activeWeather: run.weather
        }
      : EMPTY_SNAPSHOT
    for (const listener of this.listeners) listener()
  }
}
