import { resolveLegacyAudioPatch } from '@shared/audio'
import { notFound } from '@shared/errors'
import {
  cleanStoryboard,
  interpolateStoryVars,
  isStageNode,
  nextNodeForPort,
  portOutputWrites,
  storyboardEntryNodeId,
  type Storyboard,
  type StoryboardRunResult,
  type StoryNode
} from '@shared/game/storyboards'
import type { RunCaller, RunStatus, RunValue, StoryboardRunOutcome, StoryboardRunState } from '@shared/game/storyboards/run'
import { ToolError } from '../tools/types'
import { newId } from '../util/fs'
import { noteFailure, report } from '../util/report'
import { saveInPlay } from '../worlds/playLayer'
import { almanacs } from '../almanac/store'
import { storyboards } from '../worlds/storyboards'
import { worlds } from '../worlds/store'
import { weatherAround } from '../worlds/weather'
import { loadBoard } from './boards'
import { RunContext } from './context'
import { getRunFrame, getRunNode, type BranchStatus, type StepResult } from './registry'
import { storyboardRuns, type RunRef } from './runs'
import './nodes'

/** Logic steps a run may take in a row without stopping on a node that waits. */
const MAX_AUTO_STEPS = 80

export interface StartRunRequest {
  world: string
  storyboardId?: string
  /** An inline board (trigger, prop, NPC, event outcome); runs as given instead of loading `storyboardId`. */
  board?: Storyboard | null
  caller: RunCaller
  sessionId?: string | null
  initialVars?: Record<string, RunValue> | null
  /** Take over a run of this board that is already waiting here instead of starting a second one. */
  adopt?: boolean
  /** Begin at this node instead of the board's entry node (editor test runs). Ignored when the node is gone. */
  startNodeId?: string | null
  /** End any run of this board still waiting here and start a fresh one from the current board (editor test runs). */
  restart?: boolean
}

/** A finished run's result, delivered to whoever started it. */
export type RunReceiver = (result: StoryboardRunResult, run: StoryboardRunState) => void

const receivers = new Map<string, RunReceiver>()

/** Each kind of caller (chat, Play view, agent tool, trigger, event…) registers how it takes a result back. */
export function registerRunReceiver(callerKind: string, receive: RunReceiver): void {
  receivers.set(callerKind, receive)
}

/** Runs being stepped right now, so an answer can't advance a run twice at once. */
const busy = new Set<string>()

function currentNode(run: StoryboardRunState): StoryNode | null {
  return run.board.nodes.find((n) => n.id === run.nodeId) ?? null
}

/** Status is changed by many steps of one loop; reading it through here keeps each check current. */
function statusOf(run: StoryboardRunState): RunStatus {
  return run.status
}

function gotoNode(run: StoryboardRunState, nodeId: string): void {
  run.nodeId = nodeId
  run.stepTick += 1
}

/** Walks the frame stack until one sends the run somewhere; false when the stack runs out. */
function unwind(rt: RunContext, initial: BranchStatus): boolean {
  let status = initial
  while (rt.run.frames.length) {
    const frame = rt.run.frames[rt.run.frames.length - 1]
    rt.run.frames = rt.run.frames.slice(0, -1)
    const handler = getRunFrame(frame.kind)
    if (!handler) {
      report('warning', 'storyboard', `Storyboard "${rt.run.root.title}" has an unknown step frame "${frame.kind}"`)
      continue
    }
    const out = handler(frame, status, rt)
    if ('goto' in out) {
      gotoNode(rt.run, out.goto)
      return true
    }
    status = out.status
  }
  return false
}

/** Leaves `node` by `port`; false when the run has nowhere left to go. */
function leave(rt: RunContext, node: StoryNode, port: string, status: BranchStatus = 'pass'): boolean {
  const next = nextNodeForPort(rt.run.board, node.id, port)
  if (next) {
    gotoNode(rt.run, next.id)
    return true
  }
  return unwind(rt, status)
}

function buildResult(rt: RunContext, node: StoryNode | null): StoryboardRunResult {
  const run = rt.run
  const vars = rt.flags()
  const ctx = run.chatContext
  const attachRefs = [...new Set([...ctx.attachRefs, ...run.refs])]
  const chronicle = [...run.chronicle]
  if (attachRefs.length) {
    const joined = chronicle.join('\n')
    const missing = attachRefs.filter((ref) => !joined.includes(ref))
    if (missing.length) chronicle.push(`**Referenced Entities:** ${missing.join(' ')}`)
  }
  const d = node?.data
  // A sheet ref may come through a {{var}} holding "@sheet:id", "sheet:id", a link inside text, or a bare id.
  const sheetOf = (raw?: string) => {
    const text = raw ? interpolateStoryVars(raw, vars).trim() : ''
    const linked = /@?sheet:([A-Za-z0-9_.-]+)/i.exec(text)
    return linked ? linked[1] : text
  }
  const directive = d?.openingPrompt ? interpolateStoryVars(d.openingPrompt, vars).trim() : ''
  const agentPrompt = [d?.agentPrompt ? interpolateStoryVars(d.agentPrompt, vars).trim() : '', directive]
    .filter(Boolean)
    .join('\n\n')
  const openingMessage = d?.openingMessage ? interpolateStoryVars(d.openingMessage, vars).trim() : ''
  const playerSheetId = sheetOf(d?.playerSheetRef)
  const agentSheetId = sheetOf(d?.agentSheetRef)
  const targetWorldId = d?.targetWorldId || rt.world
  const nodeAudio = resolveLegacyAudioPatch(d?.audio, d?.ambientTrack)
  const hasNodeAtmosphere = Boolean(
    d?.weather !== undefined ||
      d?.moodPreset !== undefined ||
      d?.moodStrength !== undefined ||
      d?.ambientTrack !== undefined ||
      d?.effects?.length ||
      nodeAudio ||
      d?.camera
  )
  const mergedAtmosphere =
    run.atmosphere || hasNodeAtmosphere
      ? {
          ...(run.atmosphere ?? {}),
          ...(d?.weather !== undefined ? { weather: d.weather } : {}),
          ...(d?.moodPreset !== undefined ? { moodPreset: d.moodPreset } : {}),
          ...(d?.moodStrength !== undefined ? { moodStrength: d.moodStrength } : {}),
          ...(d?.ambientTrack !== undefined ? { ambientTrack: d.ambientTrack } : {}),
          ...(d?.effects?.length ? { effects: d.effects } : {}),
          ...(nodeAudio ? { audio: nodeAudio } : {}),
          ...(d?.camera ? { camera: d.camera } : {})
        }
      : undefined
  return {
    storyboardId: run.root.id,
    title: run.root.title,
    chronicle,
    vars: { ...run.vars },
    directive: directive || undefined,
    ...(agentPrompt ? { agentPrompt, promptMode: d?.promptMode ?? 'append' } : {}),
    ...(openingMessage ? { openingMessage } : {}),
    includeChronicle: d?.includeChronicle !== false,
    agentId: d?.agentId || ctx.agentId || undefined,
    style: ctx.style || undefined,
    attachRefs: attachRefs.length ? attachRefs : undefined,
    directorNotes: ctx.directorNotes.length ? [...ctx.directorNotes] : undefined,
    ...(run.sessionId ? { sessionId: run.sessionId } : {}),
    ...(node?.kind === 'chat_handoff' ? { newSession: d?.newSession !== false } : {}),
    ...(d?.targetView ? { targetView: d.targetView } : {}),
    ...(targetWorldId ? { targetWorldId } : {}),
    ...(d?.placeKey ? { targetPlaceKey: d.placeKey } : {}),
    ...(d?.playHandoffMode ? { playHandoffMode: d.playHandoffMode } : {}),
    ...(d?.userCharacterMode ? { userCharacterMode: d.userCharacterMode } : {}),
    ...(playerSheetId ? { playerSheetId } : {}),
    ...(d?.agentCharacterMode ? { agentCharacterMode: d.agentCharacterMode } : {}),
    ...(agentSheetId ? { agentSheetId } : {}),
    ...(d?.handoffSendMode ? { handoffSendMode: d.handoffSendMode } : {}),
    ...(d?.chatSettings ? { chatSettings: { ...d.chatSettings } } : {}),
    ...(d?.chatBackdropMode ? { chatBackdropMode: d.chatBackdropMode } : {}),
    ...(d?.chatBackdrop ? { chatBackdrop: d.chatBackdrop } : {}),
    ...(d?.chatPlaceStageRef ? { chatPlaceStageRef: d.chatPlaceStageRef } : {}),
    ...(mergedAtmosphere ? { atmosphere: mergedAtmosphere } : {})
  }
}

/** One Almanac entry for the whole run, so a world keeps a record of what a board did to it. */
function recordRun(rt: RunContext, result: StoryboardRunResult): void {
  const save = rt.save()
  if (!save?.almanacId || !result.chronicle.length) return
  try {
    almanacs.recordEntry(save.almanacId, {
      kind: 'world',
      title: result.title,
      summary: result.chronicle[0],
      secret: result.chronicle.join('\n'),
      ...(rt.run.caller.actorSheet ? { who: [`@sheet:${rt.run.caller.actorSheet}`] } : {})
    })
  } catch (err) {
    noteFailure(err, 'almanac', `Could not record "${result.title}" to the Almanac`)
  }
}

function finish(rt: RunContext, node: StoryNode | null): void {
  const run = rt.run
  const result = buildResult(rt, node)
  rt.result = result
  recordRun(rt, result)
  rt.settleWorld()
  if (!run.inline && run.saveId && !rt.isStandalone) {
    try {
      storyboards.markCompletedIn(run.saveId, run.root.id)
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not mark "${run.root.title}" completed`)
    }
  }
  run.status = 'done'
  storyboardRuns.remove(run)
  storyboardRuns.emit('ended', run, result)
  const receive = receivers.get(run.caller.kind)
  if (!receive) return
  try {
    receive(result, run)
  } catch (err) {
    noteFailure(err, 'storyboard', `Could not hand back the result of "${run.root.title}"`)
  }
}

/** Applies a node's step result; false when the run stopped (waiting or finished). */
function apply(rt: RunContext, node: StoryNode, res: StepResult): boolean {
  if ('wait' in res) {
    rt.run.status = 'waiting'
    return false
  }
  if ('end' in res) {
    finish(rt, res.end)
    return false
  }
  if ('goto' in res) {
    gotoNode(rt.run, res.goto)
    return true
  }
  const moved = 'unwind' in res ? unwind(rt, res.unwind) : leave(rt, node, res.port, res.status)
  if (moved) return true
  finish(rt, null)
  return false
}

function stepNode(rt: RunContext, node: StoryNode): StepResult {
  const def = getRunNode(node.kind)
  if (!def) {
    if (isStageNode(node.kind)) return { wait: true }
    report('warning', 'storyboard', `Storyboard "${rt.run.root.title}" has a "${node.kind}" node the runner can't run`)
    return { port: 'next', status: 'fail' }
  }
  try {
    if (def.step) return def.step(node, rt)
    def.effect?.(node, rt)
    return { port: 'next' }
  } catch (err) {
    noteFailure(err, 'storyboard', `Storyboard node "${node.title}" failed`)
    return { port: 'next', status: 'fail' }
  }
}

function outcome(rt: RunContext): StoryboardRunOutcome {
  return { run: rt.run, result: rt.result }
}

/** Steps the run until it waits on a node or finishes, then saves it. */
function drive(rt: RunContext): StoryboardRunOutcome {
  const run = rt.run
  if (busy.has(run.id)) return outcome(rt)
  busy.add(run.id)
  try {
    run.status = 'running'
    let auto = 0
    while (statusOf(run) === 'running') {
      const node = currentNode(run)
      if (!node) {
        finish(rt, null)
        break
      }
      rt.harvestNode(node)
      auto += 1
      if (auto > MAX_AUTO_STEPS) {
        report('warning', 'storyboard', `Storyboard "${run.root.title}" ran ${MAX_AUTO_STEPS} logic steps in a row without stopping, so it was ended`)
        finish(rt, null)
        break
      }
      if (!apply(rt, node, stepNode(rt, node))) break
    }
    if (statusOf(run) === 'waiting') {
      rt.settleWorld()
      storyboardRuns.put(run)
    }
    return outcome(rt)
  } finally {
    busy.delete(run.id)
  }
}

/** The world a board acts on: its own target world when it names one, otherwise where it was started. */
function worldFor(board: Storyboard, startedIn: string): string {
  return board.targetWorldMode === 'specific' && board.targetWorldId?.trim() ? board.targetWorldId.trim() : startedIn.trim()
}

function saveIdFor(world: string): string | null {
  return world && worlds.exists(world) ? (saveInPlay(world, true)?.id ?? null) : null
}

function freshRun(board: Storyboard, inline: boolean, req: StartRunRequest): StoryboardRunState {
  const world = worldFor(board, req.world)
  const save = world && worlds.exists(world) ? saveInPlay(world, true) : null
  const now = Date.now()
  return {
    id: newId('sbrun'),
    storyboardId: board.id,
    inline,
    world,
    saveId: save?.id ?? null,
    sessionId: req.sessionId ?? null,
    caller: req.caller,
    root: board,
    board,
    nodeId:
      (req.startNodeId && board.nodes.some((n) => n.id === req.startNodeId) ? req.startNodeId : null) ||
      storyboardEntryNodeId(board) ||
      null,
    frames: [],
    vars: { ...(req.initialVars ?? {}) },
    chronicle: [],
    refs: [],
    chatContext: { attachRefs: [], directorNotes: [] },
    shuffleBags: {},
    mood: null,
    weather: save ? weatherAround(world, save, req.caller.actorSheet || save.party?.[0] || worlds.meta(world).player || null) : null,
    cues: [],
    status: 'running',
    stepTick: 1,
    startedAt: now,
    updatedAt: now
  }
}

/** Starts a board and runs it until it waits on a node or finishes. */
export function startRun(req: StartRunRequest): StoryboardRunOutcome {
  const inline = Boolean(req.board)
  const board = req.board
    ? cleanStoryboard(req.board, req.world, req.board.id)
    : req.storyboardId?.trim()
      ? loadBoard(req.world, req.storyboardId.trim())
      : null
  if (!board) throw notFound(new ToolError(`No storyboard "${req.storyboardId ?? ''}".`))
  const world = worldFor(board, req.world)
  const waiting = storyboardRuns
    .waitingFor({ saveId: saveIdFor(world), world, sessionId: req.sessionId ?? null })
    .filter((r) => r.storyboardId === board.id && r.inline === inline && (req.adopt || r.caller.kind === req.caller.kind))
  if (req.restart) {
    for (const stale of waiting) cancelRun(stale)
  } else if (waiting[0]) {
    return { run: waiting[0], result: null }
  }
  return drive(new RunContext(freshRun(board, inline, req)))
}

function waitingRun(ref: RunRef): StoryboardRunState {
  const run = storyboardRuns.find(ref)
  if (!run) throw notFound(new ToolError('That storyboard run has ended.'))
  return run
}

/** Continues a waiting run out of the port its screen picked. */
export function resumeRun(ref: RunRef, answer: { port: string; status?: BranchStatus }): StoryboardRunOutcome {
  const run = waitingRun(ref)
  const rt = new RunContext(run)
  if (run.status !== 'waiting') return outcome(rt)
  const node = currentNode(run)
  if (!node) throw notFound(new ToolError('The node this run was waiting on is gone.'))
  run.status = 'running'
  const writes = portOutputWrites(node, answer.port, rt.flags())
  for (const w of writes) rt.setFlag(w.key, w.value)
  if (!leave(rt, node, answer.port, answer.status)) {
    finish(rt, null)
    return outcome(rt)
  }
  return drive(rt)
}

/** Ends a run without a result. */
export function cancelRun(ref: RunRef): void {
  const run = waitingRun(ref)
  run.status = 'cancelled'
  storyboardRuns.remove(run)
  storyboardRuns.emit('ended', run, null)
}

/** Changes a waiting run from its screen (stages set vars, add chronicle lines and refs) and saves it. */
export function updateRun(ref: RunRef, change: (rt: RunContext) => void): StoryboardRunState {
  const run = waitingRun(ref)
  change(new RunContext(run))
  return storyboardRuns.put(run)
}

/** Ends the run at its current node as if it reached an output node there (stages that hand off). */
export function finishRunHere(ref: RunRef): StoryboardRunOutcome {
  const rt = new RunContext(waitingRun(ref))
  finish(rt, null)
  return outcome(rt)
}

/** Clears cues a screen has played. */
export function ackRunCues(ref: RunRef, cueIds: string[]): StoryboardRunState {
  const run = waitingRun(ref)
  const done = new Set(cueIds)
  run.cues = run.cues.filter((c) => !done.has(c.id))
  return storyboardRuns.put(run)
}
