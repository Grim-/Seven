import type { AgentChoice, AgentWantsBack, StoryNode } from '@shared/game/storyboards'
import type { RunBranchStatus } from '@shared/game/storyboards/run'
import type { JsonObjectSchema, JsonSchema } from '../tools/schema'
import { ToolError } from '../tools/types'
import type { RunContext } from './context'

/** Where the run goes once the agent has answered, and what to say in the chronicle. */
export interface ShapeAnswer {
  port: string
  status?: RunBranchStatus
  note?: string
}

export interface AnswerShape {
  /** What the agent hands back, as the reply tool's parameters. */
  params: (node: StoryNode) => JsonObjectSchema
  /** One line telling the agent what this node wants. */
  asks: (node: StoryNode) => string
  /** Writes the answer onto the run and says where it goes next. */
  apply: (node: StoryNode, args: Record<string, unknown>, rt: RunContext) => ShapeAnswer
}

const shapes = new Map<AgentWantsBack, AnswerShape>()

export function registerAnswerShape(kind: AgentWantsBack, shape: AnswerShape): void {
  shapes.set(kind, shape)
}

export function answerShape(kind: AgentWantsBack | undefined): AnswerShape {
  return shapes.get(kind ?? 'text') ?? shapes.get('text')!
}

const replyVar = (node: StoryNode): string => node.data.outputVar?.trim() || 'agent_reply'
const sheetVar = (node: StoryNode): string => node.data.outputSheetVar?.trim() || 'created_sheet'

function text(args: Record<string, unknown>, key: string): string {
  const value = args[key]
  if (typeof value !== 'string' || !value.trim()) {
    throw new ToolError(`Give ${key}: the text this storyboard asked for.`)
  }
  return value.trim()
}

registerAnswerShape('text', {
  params: () => ({
    type: 'object',
    required: ['reply'],
    properties: { reply: { type: 'string', description: 'Your answer, in full, as the board should show it.' } }
  }),
  asks: () => 'Answer in your own words.',
  apply: (node, args, rt) => {
    const reply = text(args, 'reply')
    rt.setFlag(replyVar(node), reply)
    return { port: 'next', note: reply }
  }
})

registerAnswerShape('choices', {
  params: (node) => ({
    type: 'object',
    required: ['choices'],
    properties: {
      choices: {
        type: 'array',
        minItems: 2,
        maxItems: Math.max(2, Math.min(8, node.data.wantChoiceCount ?? 2)),
        description: 'The options to offer the player.',
        items: {
          type: 'object',
          required: ['label'],
          properties: {
            label: { type: 'string', description: 'What the player sees on the option.' },
            checkId: { type: 'string', description: 'Optional check this option rolls, such as a skill id.' },
            dc: { type: 'number', description: 'Optional difficulty for that check.' },
            chancePercent: { type: 'number', minimum: 1, maximum: 100, description: 'Optional flat chance instead of a check.' },
            outcomeText: { type: 'string', description: 'Optional line shown when the option is taken.' }
          }
        } satisfies JsonSchema
      }
    }
  }),
  asks: (node) => `Offer ${Math.max(2, Math.min(8, node.data.wantChoiceCount ?? 2))} options the player can pick from.`,
  apply: (node, args, rt) => {
    const raw = Array.isArray(args.choices) ? args.choices : []
    const choices: AgentChoice[] = raw
      .map((c) => (c && typeof c === 'object' ? (c as Record<string, unknown>) : {}))
      .map((c) => ({
        label: typeof c.label === 'string' ? c.label.trim() : '',
        ...(typeof c.checkId === 'string' && c.checkId.trim() ? { checkId: c.checkId.trim() } : {}),
        ...(typeof c.dc === 'number' ? { dc: c.dc } : {}),
        ...(typeof c.chancePercent === 'number' ? { chancePercent: c.chancePercent } : {}),
        ...(typeof c.outcomeText === 'string' && c.outcomeText.trim() ? { outcomeText: c.outcomeText.trim() } : {})
      }))
      .filter((c) => Boolean(c.label))
    if (choices.length < 2) throw new ToolError('Give choices: at least two options, each with a label.')
    rt.setFlag(replyVar(node), JSON.stringify(choices))
    return { port: 'next', note: `Options: ${choices.map((c) => c.label).join(' · ')}` }
  }
})

registerAnswerShape('fields', {
  params: (node) => {
    const properties: Record<string, JsonSchema> = {}
    for (const field of node.data.wantFields ?? []) {
      const description = field.label?.trim() || field.key
      if (field.kind === 'number') properties[field.key] = { type: 'number', description }
      else if (field.kind === 'boolean') properties[field.key] = { type: 'boolean', description }
      else if (field.kind === 'entry') {
        properties[field.key] = {
          type: 'string',
          description: `${description} — a link such as @${field.entryKind || 'sheet'}:<id>`
        }
      } else properties[field.key] = { type: 'string', description }
    }
    return {
      type: 'object',
      required: (node.data.wantFields ?? []).map((f) => f.key),
      properties
    }
  },
  asks: (node) =>
    `Fill in: ${(node.data.wantFields ?? []).map((f) => `${f.label?.trim() || f.key} (${f.kind})`).join(', ')}.`,
  apply: (node, args, rt) => {
    const filled: string[] = []
    for (const field of node.data.wantFields ?? []) {
      const value = args[field.key]
      if (field.kind === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)) throw new ToolError(`Give ${field.key} as a number.`)
        rt.setFlag(field.key, value)
      } else if (field.kind === 'boolean') {
        if (typeof value !== 'boolean') throw new ToolError(`Give ${field.key} as true or false.`)
        rt.setFlag(field.key, value)
      } else {
        const clean = text(args, field.key)
        rt.setFlag(field.key, clean)
        if (field.kind === 'entry' && clean.startsWith('@')) rt.addRef(clean)
      }
      filled.push(`${field.key}=${String(args[field.key])}`)
    }
    if (!filled.length) throw new ToolError('This storyboard node asks for no fields, so there is nothing to fill in.')
    return { port: 'next', note: filled.join(', ') }
  }
})

registerAnswerShape('create', {
  params: (node) => ({
    type: 'object',
    required: ['ref'],
    properties: {
      ref: {
        type: 'string',
        description: `The link to what you made, such as @${node.data.wantCreateKind || 'sheet'}:<id>.`
      },
      summary: { type: 'string', description: 'One line on what you made.' }
    }
  }),
  asks: (node) =>
    `Make the ${node.data.wantCreateKind || 'sheet'} with your normal tools, then hand back its link.`,
  apply: (node, args, rt) => {
    const ref = text(args, 'ref')
    const kind = node.data.wantCreateKind || 'sheet'
    const clean = ref.startsWith('@') ? ref : `@${kind}:${ref}`
    rt.setFlag(sheetVar(node), clean.replace(new RegExp(`^@${kind}:`), ''))
    rt.setFlag(replyVar(node), clean)
    rt.addRef(clean)
    const summary = typeof args.summary === 'string' ? args.summary.trim() : ''
    return { port: 'next', note: summary || clean }
  }
})

registerAnswerShape('task', {
  params: () => ({
    type: 'object',
    required: ['done', 'summary'],
    properties: {
      done: { type: 'boolean', description: 'True when you finished what the board asked.' },
      summary: { type: 'string', description: 'What you did, or why you could not.' }
    }
  }),
  asks: () => 'Do what the board asked, then report whether it is done.',
  apply: (node, args, rt) => {
    if (typeof args.done !== 'boolean') throw new ToolError('Give done as true or false.')
    const summary = text(args, 'summary')
    rt.setFlag(replyVar(node), summary)
    return { port: args.done ? 'done' : 'failed', status: args.done ? 'pass' : 'fail', note: summary }
  }
})
