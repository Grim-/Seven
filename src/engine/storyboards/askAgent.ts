import { interpolateStoryVars, type StoryNode } from '@shared/game/storyboards'
import type { StoryboardRunRef, StoryboardRunState } from '@shared/game/storyboards/run'
import type { ChatElement } from '@shared/chatElements'
import type { ChatMessage, SessionMeta } from '@shared/types'
import { registerExtraTools } from '../tools/extra'
import { ToolError, type ToolDef } from '../tools/types'
import { newId } from '../util/fs'
import { noteFailure, report } from '../util/report'
import { RunContext } from './context'
import { resumeRun, updateRun } from './runner'
import { storyboardRuns } from './runs'
import { answerShape } from './shapes'

/** What asking an agent needs from the chat side of the engine, handed over at startup. */
export interface AskAgentHost {
  send: (sessionId: string, text: string, modelText: string, elements: ChatElement[]) => Promise<unknown>
  onTurnFinished: (fn: (sessionId: string, message: ChatMessage) => void) => void
  sessions: () => SessionMeta[]
  newSession: (agentId: string) => SessionMeta
  agentName: (agentId: string | null) => string
  agentId: (wanted: string) => string
}

let host: AskAgentHost | null = null

/** Called once at startup, so the storyboard runner can talk to chats without owning them. */
export function setAskAgentHost(next: AskAgentHost): void {
  host = next
  next.onTurnFinished(onTurnFinished)
}

/** A board waiting on an agent: one open question, answered by the reply tool made for it. */
export interface BoardRequest {
  id: string
  run: StoryboardRunRef
  nodeId: string
  boardTitle: string
  sessionId: string
  agentId: string | null
  /** Set once the question has actually reached the agent's chat. */
  sent: boolean
}

const open = new Map<string, BoardRequest>()

/** Retries while the chat is mid-turn, the way the engine's chat nudge does. */
const SEND_RETRY_MS = 2000
const SEND_TRIES = 60

function nodeOf(run: StoryboardRunState, nodeId: string): StoryNode | null {
  return run.board.nodes.find((n) => n.id === nodeId) ?? null
}

function close(id: string): void {
  open.delete(id)
}

/** The reply tool for one open request: it holds the request itself, so the agent passes no ids. */
function replyTool(req: BoardRequest): ToolDef | null {
  const run = storyboardRuns.find(req.run)
  const node = run ? nodeOf(run, req.nodeId) : null
  if (!run || !node) {
    close(req.id)
    return null
  }
  const shape = answerShape(node.data.wantsBack)
  return {
    name: 'storyboard_reply',
    group: 'ui',
    needsWorkspace: false,
    maxRepeats: 1,
    activity: () => `answering "${req.boardTitle}"`,
    description: `Answer the storyboard "${req.boardTitle}", which is waiting on you: ${shape.asks(node)}`,
    params: shape.params(node),
    async execute(params) {
      const live = storyboardRuns.find(req.run)
      const liveNode = live ? nodeOf(live, req.nodeId) : null
      if (!live || !liveNode) {
        close(req.id)
        throw new ToolError('That storyboard is no longer waiting for an answer.')
      }
      let note = ''
      let port = 'next'
      let status: 'pass' | 'fail' | undefined
      updateRun(req.run, (rt) => {
        const answer = shape.apply(liveNode, params, rt)
        port = answer.port
        status = answer.status
        note = answer.note ?? ''
        if (liveNode.data.recordToChronicle !== false && note) {
          rt.recordBeat(`**${host?.agentName(req.agentId) ?? 'Agent'}:** ${note}`)
        }
      })
      close(req.id)
      resumeRun(req.run, { port, status })
      return `Answered "${req.boardTitle}". The storyboard carried on.`
    }
  }
}

registerExtraTools((sessionId) => {
  const tools: ToolDef[] = []
  for (const req of open.values()) {
    if (req.sessionId !== sessionId) continue
    const tool = replyTool(req)
    if (tool) tools.push(tool)
  }
  return tools
})

/** The chat a run talks in: the run's own session, the world save's Play DM chat, or a new chat. */
function sessionFor(rt: RunContext, agentId: string): string {
  if (rt.run.sessionId) return rt.run.sessionId
  if (!host) throw new ToolError('Chats are not ready yet, so this storyboard cannot ask an agent.')
  const save = rt.save()
  if (save) {
    const dm = host
      .sessions()
      .find((s) => s.scene?.mode === 'gameplay' && s.scene.worldId === rt.world && (!save.id || s.scene.saveId === save.id))
    if (dm) return dm.id
  }
  return host.newSession(agentId).id
}

function sendRequest(req: BoardRequest, node: StoryNode, prompt: string, asks: string): void {
  let tries = 0
  const attempt = (): void => {
    if (!open.has(req.id)) return
    const shown = `**${req.boardTitle}** asks: ${node.title || 'answer this'}`
    const forModel = [
      `A storyboard you are running, "${req.boardTitle}", has stopped and is waiting for you.`,
      prompt,
      asks,
      'Call storyboard_reply when you have the answer. Nothing else continues the board.'
    ].join('\n\n')
    host
      ?.send(req.sessionId, shown, forModel, [
        { type: 'board_request', data: { runId: req.run.id, nodeId: req.nodeId, board: req.boardTitle, asks } }
      ])
      .then(() => {
        const live = open.get(req.id)
        if (live) live.sent = true
      })
      .catch((err: unknown) => {
        tries += 1
        if (tries < SEND_TRIES) {
          setTimeout(attempt, SEND_RETRY_MS)
          return
        }
        noteFailure(err, 'storyboard', `Could not ask the agent for "${req.boardTitle}"`)
      })
  }
  attempt()
}

/** Opens the board's question to an agent and leaves the run waiting for the reply tool. */
export function askAgent(rt: RunContext, node: StoryNode): void {
  const existing = [...open.values()].find((r) => r.run.id === rt.run.id && r.nodeId === node.id)
  if (existing) return
  const wanted = node.data.agentId?.trim() || rt.run.chatContext.agentId || ''
  const agentId = host?.agentId(wanted) ?? wanted
  const sessionId = sessionFor(rt, agentId)
  rt.run.sessionId = sessionId
  const req: BoardRequest = {
    id: newId('sbask'),
    run: { id: rt.run.id, saveId: rt.run.saveId },
    nodeId: node.id,
    boardTitle: rt.run.root.title,
    sessionId,
    agentId,
    sent: false
  }
  open.set(req.id, req)
  rt.run.agentRequestId = req.id
  const vars = rt.flags()
  const prompt = interpolateStoryVars(node.data.prompt || node.data.text || 'Respond to the player.', vars).trim()
  sendRequest(req, node, prompt, answerShape(node.data.wantsBack).asks(node))
}

/** A plain-text answer needs no tool call: the reply itself is the answer when the turn ends. */
function onTurnFinished(sessionId: string, message: ChatMessage): void {
  for (const req of [...open.values()]) {
    if (req.sessionId !== sessionId || !req.sent) continue
    const run = storyboardRuns.find(req.run)
    const node = run ? nodeOf(run, req.nodeId) : null
    if (!run || !node) {
      close(req.id)
      continue
    }
    if ((node.data.wantsBack ?? 'text') !== 'text') continue
    const reply = message.parts
      .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
      .map((p) => p.text)
      .join('')
      .trim()
    if (!reply) continue
    close(req.id)
    try {
      updateRun(req.run, (rt) => {
        rt.setFlag(node.data.outputVar?.trim() || 'agent_reply', reply)
        if (node.data.recordToChronicle !== false) {
          rt.recordBeat(`**${host?.agentName(req.agentId) ?? 'Agent'}:** ${reply}`)
        }
      })
      resumeRun(req.run, { port: 'next' })
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not carry on "${req.boardTitle}" after the agent answered`)
    }
  }
}

/** After a restart, runs that were waiting on an agent ask again; the lost generation is not the run. */
export function reaskWaitingRuns(runs: readonly StoryboardRunState[]): void {
  for (const run of runs) {
    if (!run.agentRequestId || run.status !== 'waiting') continue
    const node = run.nodeId ? nodeOf(run, run.nodeId) : null
    if (!node) continue
    try {
      run.agentRequestId = undefined
      askAgent(new RunContext(run), node)
    } catch (err) {
      report('warning', 'storyboard', `Could not ask the agent again for "${run.root.title}": ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}
