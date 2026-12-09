import type { GatherAnswer, GatherItem, QuestionAnswer } from '@shared/types'
import type { StoryboardRunResult } from '@shared/game/storyboards'
import { ToolError, str, type ToolDef } from '../../engine/tools/types'
import { presentationTool } from '../../engine/present/define'
import { allSources, sourceFor } from '../../engine/sources/registry'
import { runLines } from '../../engine/storyboards/cues'
import { startRun } from '../../engine/storyboards/runner'
import { sessionWorld } from '../../engine/worlds/chatWorld'
import { storyboards } from '../../engine/worlds/storyboards'

const choices = presentationTool({
  type: 'choices',
  group: 'ui',
  fixed: true,
  description:
    'Ask the user one or more multiple-choice questions, or offer them choices (what to do next, which option they like, where a story goes). Waits for their answer. Put the question in question and only short answer labels in options; never put a question in options. Do not use it to ask permission for tools.',
  fields: {
    questions: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      description: '1 to 4 questions, asked one after another',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'One question' },
          options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 6, description: '2 to 6 short answer labels (a few words each), not questions' },
          multiSelect: { type: ['boolean', 'null'], description: 'true if the user may pick more than one' }
        }
      }
    }
  },
  check: (f) => {
    const list = Array.isArray(f.questions) ? (f.questions as Record<string, unknown>[]) : []
    if (!list.length) throw new ToolError('Give questions as a list of 1 to 4, e.g. [{"question": "Which colour?", "options": ["Red", "Blue"]}].')
    list.forEach((q, i) => {
      const n = list.length > 1 ? ` (question ${i + 1})` : ''

      if (typeof q.question !== 'string' || !q.question.trim())
        throw new ToolError(`Each item needs its question text in "question"${n}`)

      const options = Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === 'string' && o.trim() !== '') : []

      if (options.length < 2)
        throw new ToolError(`Give at least 2 options${n}`)

    })
  },
  title: (f) => {
    const list = Array.isArray(f.questions) ? (f.questions as Record<string, unknown>[]) : []
    return typeof list[0]?.question === 'string' ? (list[0].question as string) : 'Choices'
  },
  run: async (f, ctx) => {
    const list = f.questions as { question: string; options: string[]; multiSelect?: boolean | null }[]
    const answers: { question: string; choices: string[]; other: string | null }[] = []
    for (const q of list) {
      const options = q.options.filter((o) => typeof o === 'string' && o.trim() !== '')
      const answer = (await ctx.ui.ask('question', { question: q.question, options, multiSelect: q.multiSelect === true, allowOther: true })) as QuestionAnswer
      answers.push({ question: q.question, choices: answer.choices, other: answer.other })
    }
    const lines = answers.map((a) => {
      const picked = a.choices.length ? `chose ${a.choices.join(', ')}` : ''
      const other = a.other ? `wrote "${a.other}"` : ''
      return `- ${a.question} The user ${[picked, other].filter(Boolean).join(' and ') || 'did not answer'}.`
    })
    return { text: `${lines.join('\n')}\nAct on ${answers.length > 1 ? 'these answers' : 'this answer'} now. Do not ask the same thing again.`, fields: { answers } }
  }
})

const notify: ToolDef = {
  name: 'notify_user',
  group: 'ui',
  needsWorkspace: false,
  description: 'Show the user a short notification without waiting for a reply.',
  params: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'A few words' },
      message: { type: 'string', description: 'One or two sentences' }
    }
  },
  async execute(params, ctx) {
    ctx.ui.notify(str(params, 'title'), str(params, 'message'))
    return 'Notification shown.'
  }
}

const gather: ToolDef = {
  name: 'gather_from_user',
  group: 'ui',
  needsWorkspace: false,
  maxRepeats: 2,
  activity: () => 'waiting for the data',
  description: 'Ask the user for data to work from (pasted text, a web page, library entries, a file…). Waits, then returns it all, or says why not.',
  params: {
    type: 'object',
    properties: {
      purpose: { type: 'string', description: 'What you will do with it, e.g. "build a persona of this character from your chats with them"' },
      wants: { type: ['string', 'null'], description: 'What would help most, or null' },
      sources: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Which sources to offer; null offers all' }
    }
  },
  async execute(params, ctx) {
    const purpose = str(params, 'purpose').trim()
    if (!purpose) throw new ToolError('Give purpose: what you will do with the data, e.g. "build a persona of this character from your chats with them".')
    const available = allSources()
    const asked = Array.isArray(params.sources) ? params.sources.map((x) => String(x).trim().toLowerCase()).filter(Boolean) : []
    const unknown = asked.filter((k) => !sourceFor(k))
    if (unknown.length) throw new ToolError(`No source ${unknown.map((u) => `"${u}"`).join(', ')}. Sources: ${available.map((s) => s.kind).join(', ')}, or null for all.`)
    const offered = asked.length ? available.filter((s) => asked.includes(s.kind)) : available
    const wants = typeof params.wants === 'string' && params.wants.trim() ? params.wants.trim() : null
    const raw = (await ctx.ui.ask('gather', { purpose, wants, sources: offered.map(({ kind, label, icon }) => ({ kind, label, icon })) })) as Partial<GatherAnswer> | null
    const declined = typeof raw?.declined === 'string' ? raw.declined : null
    if (declined !== null) return `The user didn't give the data${declined ? `: ${declined}` : '.'}`
    const items = (Array.isArray(raw?.items) ? raw.items : []).filter((i): i is GatherItem => Boolean(i) && typeof i === 'object' && offered.some((s) => s.kind === (i as GatherItem).source)).slice(0, 30)
    if (!items.length) return 'The user sent nothing.'
    const parts: string[] = []
    const failed: string[] = []
    for (const [i, item] of items.entries()) {
      const source = sourceFor(item.source)!
      try {
        const got = await source.read(item.data ?? {}, { agentId: ctx.agentId, sessionId: ctx.sessionId, signal: ctx.signal })
        parts.push(`## ${i + 1}. ${got.title ?? item.title}\n${got.text.trim()}`)
      } catch (err) {
        failed.push(`${i + 1}. ${item.title}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    const head = `The user gave ${items.length} source${items.length === 1 ? '' : 's'} for "${purpose}".`
    const problems = failed.length ? `\nCould not read:\n${failed.join('\n')}` : ''
    return `${head}${problems}\n\n${parts.join('\n\n')}`.trim()
  }
}

const suggest = presentationTool({
  type: 'suggest',
  group: 'ui',
  fixed: true,
  terminal: true,
  description: 'Replies the user can send with one tap, offered as jumping off points once your reply ends.',
  fields: {
    replies: {
      type: 'array',
      items: { type: 'string' },
      description: 'short and varied plain-text suggestions.'
    }
  },
  title: () => 'Suggestions',
  result: (f) => `The ${(Array.isArray(f.replies) ? f.replies : []).length} replies will be shown to the user as buttons when your reply ends. Don't call suggest again in this reply.`
})

const runStoryboard: ToolDef = {
  name: 'run_storyboard',
  group: 'ui',
  needsWorkspace: false,
  maxRepeats: 2,
  activity: () => 'running storyboard with user',
  description:
    'Run an interactive @storyboard node graph (branching decision, skill check, illustrated scroll, visual novel scene, or card draw) for the user mid-chat. Waits until they finish, then returns their Chronicle, choices, dice rolls, directive, and final variables.',
  params: {
    type: 'object',
    required: ['storyboard'],
    properties: {
      storyboard: { type: 'string', description: 'Storyboard ID, title, <world>/<id>, or @storyboard:<id> link' },
      world: { type: ['string', 'null'], description: 'Optional world ID to search (defaults to this chat\'s bound world, then global storyboards)' },
      vars: {
        type: ['object', 'null'],
        description: 'Optional initial {{var}} key/value pairs passed into the storyboard (strings, numbers, or booleans)'
      },
      presentation: {
        type: ['string', 'null'],
        enum: ['inline', 'stage', null],
        description: 'Optional presentation override: "inline" (compact card in chat) or "stage" (full illustrated overlay)'
      }
    }
  },
  async execute(params, ctx) {
    const rawRef = str(params, 'storyboard').trim().replace(/^@storyboard:/i, '')
    if (!rawRef) throw new ToolError('Give storyboard: an ID, title, <world>/<id>, or @storyboard:<id>.')
    const explicitWorld = typeof params.world === 'string' ? params.world.trim() : ''
    const slashIdx = rawRef.indexOf('/')
    const refWorld = slashIdx > 0 ? rawRef.slice(0, slashIdx).trim() : ''
    const refKey = slashIdx > 0 ? rawRef.slice(slashIdx + 1).trim() : rawRef
    const boundWorld = sessionWorld(ctx.sessionId, ctx.agentId) ?? ''
    const scopes = refWorld
      ? [refWorld]
      : explicitWorld
        ? [explicitWorld, '']
        : boundWorld
          ? [boundWorld, '']
          : ['']
    const q = refKey.toLowerCase()
    const matchIn = (scope: string) => {
      const list = storyboards.list(scope)
      const hit = list.find((b) => b.id === refKey || b.id.toLowerCase() === q || b.title.toLowerCase() === q)
      return hit ? { world: scope, board: hit } : null
    }
    let resolved: { world: string; board: ReturnType<typeof storyboards.list>[number] } | null = null
    for (const scope of scopes) {
      resolved = matchIn(scope)
      if (resolved) break
    }
    if (!resolved) {
      const available = scopes
        .flatMap((scope) => storyboards.list(scope).map((b) => (scope ? `${b.title} (${scope}/${b.id})` : `${b.title} (${b.id})`)))
        .slice(0, 12)
        .join(', ')
      throw new ToolError(`No storyboard "${rawRef}".${available ? ` Available: ${available}` : ''}`)
    }
    const { world: resolvedWorld, board: found } = resolved
    const rawVars = params.vars && typeof params.vars === 'object' && !Array.isArray(params.vars)
      ? (params.vars as Record<string, unknown>)
      : null
    const initialVars: Record<string, string | number | boolean> = {}
    if (rawVars) {
      for (const [k, v] of Object.entries(rawVars)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') initialVars[k] = v
      }
    }
    const presRaw = typeof params.presentation === 'string' ? params.presentation : undefined
    const presentation: 'inline' | 'stage' =
      presRaw === 'inline' || presRaw === 'stage'
        ? presRaw
        : found.presentation === 'stage'
          ? 'stage'
          : 'inline'

    const outcome = startRun({
      world: resolvedWorld,
      storyboardId: found.id,
      caller: { kind: 'agent_tool', ref: ctx.sessionId ?? '' },
      sessionId: ctx.sessionId ?? null,
      initialVars
    })
    if (outcome.run.status !== 'waiting') {
      const lines = runLines(outcome.run)
      return `[STORYBOARD COMPLETED — ${outcome.result?.title || found.title}]${lines.length ? `\n${lines.join('\n')}` : ''}`
    }

    const result = (await ctx.ui.ask('storyboard', {
      run: { id: outcome.run.id, saveId: outcome.run.saveId },
      storyboardId: found.id,
      title: found.title,
      world: resolvedWorld,
      presentation,
      ...(Object.keys(initialVars).length ? { initialVars } : {})
    })) as Partial<StoryboardRunResult> | null

    if (!result || result.cancelled) {
      return `The user cancelled the storyboard "${found.title}".`
    }

    const sections: string[] = [`[STORYBOARD COMPLETED — ${result.title || found.title}]`]
    if (result.includeChronicle !== false && Array.isArray(result.chronicle) && result.chronicle.length > 0) {
      sections.push(`Chronicle:\n${result.chronicle.map((line) => `- ${line}`).join('\n')}`)
    }
    if (result.vars && Object.keys(result.vars).length > 0) {
      const pairs = Object.entries(result.vars)
        .filter(([k]) => !k.startsWith('__'))
        .map(([k, v]) => `${k}=${String(v)}`)
      if (pairs.length) sections.push(`Variables: ${pairs.join(', ')}`)
    }
    if (result.directive?.trim()) {
      sections.push(`Directive: ${result.directive.trim()}`)
    }
    sections.push('Continue the conversation immediately from these choices and outcomes.')
    return sections.join('\n\n')
  }
}

export const UI_TOOLS: ToolDef[] = [choices, notify, gather, suggest, runStoryboard]
