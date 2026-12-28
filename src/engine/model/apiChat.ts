import OpenAI from 'openai'
import Anthropic from '@anthropic-ai/sdk'
import type { ChatHistoryItem, FunctionCallItem as ChatModelFunctionCall, ModelItem as ChatModelResponse, SegmentItem as ChatModelSegment } from '../chat/items'
import type { RemoteApi, RemoteSpec, ServerTimings, ToolChoiceMode } from '@shared/types'
import { classifyRemoteModel, isImageModel, normalizeGoogleBase, remoteApiMeta, sortRemoteModels, type RemoteModelInfo } from '@shared/remoteModels'
import { noteFailure } from '../util/report'
import fs from 'node:fs'
import path from 'node:path'
import { data } from '../data/hub'
import { classify } from '../data/assets'
import { cleanupAbortedReply } from '../chat/cacheHelpers'
import { imageItem, imagesIn } from '../chat/history'

const DEFAULT_MAX_TOKENS = 4096
const CHARS_PER_TOKEN = 3.6

export interface ApiTarget {
  id: string
  spec: RemoteSpec
  key: string | null
  contextSize: number
  local?: boolean
  vision?: boolean
  keepThinking?: boolean
  noCachePrompt?: boolean
  onTimings?: (timings: ServerTimings) => void
}

export interface ApiSampling {
  temperature?: number
  topP?: number
  maxTokens?: number
  effort?: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh'
  budgets?: { thoughtTokens: number }
}

export type ToolTerminal = boolean | 'after_text'

/** Returns true when every tool call in a round succeeded and is terminal for the current reply state. */
export function shouldStopAfterCalls(outcomes: readonly { terminal?: ToolTerminal; failed: boolean }[], hasText: boolean): boolean {
  if (!outcomes.length) return false
  return outcomes.every((o) => !o.failed && (o.terminal === true || (o.terminal === 'after_text' && hasText)))
}

type Handler = { description?: string; params?: unknown; terminal?: ToolTerminal; handler: (params: unknown) => unknown }

export interface PromptOptions extends ApiSampling {
  functions?: Record<string, Handler>
  toolChoice?: ToolChoiceMode
  extra?: Record<string, unknown>
  /** This prompt will be added to and sent again, so a service that caches only when told to should keep it. */
  cachePrefix?: boolean
  maxRounds?: number
  images?: string[]
  takeImages?: () => string[]
  signal?: AbortSignal
  onResponseChunk?: (chunk: { type?: 'segment'; segmentType?: 'thought'; text: string }) => void
  onFunctionCallParamsChunk?: (chunk: { callIndex: number; functionName: string; paramsChunk: string; done: boolean }) => void
}

interface Call {
  id: string
  name: string
  args: string
  thoughtSignature?: string
}

interface Round {
  text: string
  thought: string
  calls: Call[]
  input: number
  output: number
  cached: number
  cacheReported: boolean
  evaluated: number | null
  timings?: ServerTimings
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function estimate(value: unknown): number {
  return Math.ceil(JSON.stringify(value ?? '').length / CHARS_PER_TOKEN)
}

function resultText(result: unknown): string {
  return typeof result === 'string' ? result : JSON.stringify(result ?? null)
}

function schemaOf(params: unknown): Record<string, unknown> {
  return params && typeof params === 'object' ? (params as Record<string, unknown>) : { type: 'object', properties: {} }
}

function friendly(err: unknown, target: ApiTarget): Error {
  const status = (err as { status?: number })?.status
  const where = target.local ? 'llama-server' : (target.spec.baseUrl ?? remoteApiMeta(target.spec.api).defaultHost)
  const raw = err instanceof Error ? err.message : String(err)
  const detail = raw && !raw.startsWith(`HTTP ${status}`) ? ` (${raw})` : ''
  if (status === 401 || status === 403) return new Error(`${where} refused the key for ${target.spec.model}.${detail} Check it in Models.`)
  if (status === 404) return new Error(`${where} has no accessible model called "${target.spec.model}".${detail} Check the model name or click Fetch list in Models.`)
  if (status === 429) return new Error(`${where} is rate limiting: wait a moment and try again. (${raw})`)
  if (status === 400 && /context|too long|maximum.*tokens/i.test(raw)) return new Error(`The conversation is too long for ${target.spec.model}. Summarise the chat or start a new one. (${raw})`)
  if (!status && /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network/i.test(raw)) return new Error(`Can't reach ${where}. Check the address and that it's online.`)
  return new Error(`${where}: ${raw}`)
}

async function readHttpError(res: Response): Promise<Error> {
  const raw = await res.text()
  let message = res.statusText || `HTTP ${res.status}`
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } } | null
      if (parsed?.error?.message) message = parsed.error.message
    } catch (err) {
      noteFailure(err, 'models', 'Could not parse remote provider error JSON')
      message = raw.slice(0, 300)
    }
  } else if (raw.trim()) {
    message = raw.slice(0, 300)
  }
  return Object.assign(new Error(message), { status: res.status })
}

class ThinkSplitter {
  private inside = false
  private pending = ''

  push(text: string, emit: (kind: 'text' | 'thought', text: string) => void): void {
    this.pending += text
    for (;;) {
      const tag = this.inside ? '</think>' : '<think>'
      const at = this.pending.indexOf(tag)
      if (at >= 0) {
        if (at > 0) emit(this.inside ? 'thought' : 'text', this.pending.slice(0, at))
        this.pending = this.pending.slice(at + tag.length)
        this.inside = !this.inside
        continue
      }
      const keep = this.partial(tag)
      const out = this.pending.slice(0, this.pending.length - keep)
      if (out) emit(this.inside ? 'thought' : 'text', out)
      this.pending = this.pending.slice(this.pending.length - keep)
      return
    }
  }

  private partial(tag: string): number {
    for (let n = Math.min(tag.length - 1, this.pending.length); n > 0; n--) if (tag.startsWith(this.pending.slice(-n))) return n
    return 0
  }

  flush(emit: (kind: 'text' | 'thought', text: string) => void): void {
    if (this.pending) emit(this.inside ? 'thought' : 'text', this.pending)
    this.pending = ''
  }
}

function imageBytes(ref: string): { mime: string; data: string } | null {
  const meta = data.assets.metaFor(ref)
  if (meta) return meta.kind === 'image' ? { mime: meta.mime, data: data.assets.readBytes(meta).toString('base64') } : null
  if (!path.isAbsolute(ref) || !fs.existsSync(ref)) return null
  const { mime, kind } = classify(ref)
  return kind === 'image' ? { mime, data: fs.readFileSync(ref).toString('base64') } : null
}

function imagePart(ref: string): OpenAI.Chat.ChatCompletionContentPartImage | null {
  const img = imageBytes(ref)
  return img ? { type: 'image_url', image_url: { url: `data:${img.mime};base64,${img.data}` } } : null
}

function openaiMessages(items: ChatHistoryItem[], known: Set<string>, vision: boolean, thinking: boolean): OpenAI.Chat.ChatCompletionMessageParam[] {
  const out: OpenAI.Chat.ChatCompletionMessageParam[] = []
  let n = 0
  for (const item of items) {
    if (item.type === 'system') {
      if (item.text) out.push({ role: 'system', content: typeof item.text === 'string' ? item.text : String(item.text) })
      continue
    }
    if (item.type === 'user') {
      const images = vision ? imagesIn(item).map(imagePart).filter((p): p is OpenAI.Chat.ChatCompletionContentPartImage => p !== null) : []
      if (images.length) out.push({ role: 'user', content: [...(item.text ? [{ type: 'text' as const, text: item.text }] : []), ...images] })
      else if (item.text) out.push({ role: 'user', content: item.text })
      continue
    }
    let text = ''
    let thought = ''
    let calls: { id: string; call: ChatModelFunctionCall }[] = []
    const flush = () => {
      if (!text && !calls.length) return
      out.push({
        role: 'assistant',
        content: text || null,
        ...(thinking && thought ? { reasoning_content: thought } : {}),
        ...(calls.length
          ? {
              tool_calls: calls.map((c) => ({
                id: c.id,
                type: 'function' as const,
                function: { name: c.call.name, arguments: JSON.stringify(c.call.params ?? {}) },
                ...(c.call.thoughtSignature ? { extra_content: { google: { thought_signature: c.call.thoughtSignature } } } : {})
              }))
            }
          : {})
      } as OpenAI.Chat.ChatCompletionMessageParam)
      for (const c of calls) out.push({ role: 'tool', tool_call_id: c.id, content: resultText(c.call.result) })
      text = ''
      thought = ''
      calls = []
    }
    for (const r of item.response) {
      if (typeof r === 'string') {
        if (calls.length) flush()
        text += r
      } else if (r.type === 'segment') {
        if (calls.length) flush()
        if (r.segmentType === 'thought') thought += r.text
      } else if (r.type === 'functionCall') {
        if (known.has(r.name)) {
          if (r.startsNewChunk && calls.length) flush()
          calls.push({ id: `call_${n++}`, call: r })
        } else {
          flush()
          out.push({ role: 'user', content: `[${r.name}] ${resultText(r.result)}` })
        }
      }
    }
    flush()
  }
  return out
}

type AnthropicBlock = Anthropic.Messages.ContentBlockParam

function anthropicMessages(items: ChatHistoryItem[], known: Set<string>): { system: string; messages: Anthropic.Messages.MessageParam[] } {
  const system: string[] = []
  const raw: { role: 'user' | 'assistant'; content: AnthropicBlock[] }[] = []
  let n = 0
  const push = (role: 'user' | 'assistant', block: AnthropicBlock) => {
    const last = raw[raw.length - 1]
    if (last && last.role === role) last.content.push(block)
    else raw.push({ role, content: [block] })
  }
  for (const item of items) {
    if (item.type === 'system') {
      if (item.text) system.push(typeof item.text === 'string' ? item.text : String(item.text))
      continue
    }
    if (item.type === 'user') {
      if (item.text) push('user', { type: 'text', text: item.text })
      continue
    }
    let results: AnthropicBlock[] = []
    const flush = () => {
      for (const b of results) push('user', b)
      results = []
    }
    for (const r of item.response) {
      if (typeof r === 'string') {
        if (results.length) flush()
        if (r) push('assistant', { type: 'text', text: r })
      } else if (r.type === 'functionCall') {
        if (known.has(r.name)) {
          if (r.startsNewChunk) flush()
          const id = `call_${n++}`
          push('assistant', { type: 'tool_use', id, name: r.name, input: (r.params ?? {}) as Record<string, unknown> })
          results.push({ type: 'tool_result', tool_use_id: id, content: resultText(r.result) })
        } else {
          flush()
          push('user', { type: 'text', text: `[${r.name}] ${resultText(r.result)}` })
        }
      }
    }
    flush()
  }
  if (raw[0]?.role === 'assistant') raw.unshift({ role: 'user', content: [{ type: 'text', text: '(continue)' }] })
  return { system: system.join('\n\n'), messages: raw }
}

function resolveOpenAiToolChoice(choice: ToolChoiceMode | undefined, fns: Record<string, Handler>): OpenAI.Chat.ChatCompletionToolChoiceOption | undefined {
  if (!choice || choice === 'auto') return undefined
  if (choice === 'none') return 'none'
  if (choice === 'required') return 'required'
  if (choice === 'force_reason') {
    if (fns['reason']) return { type: 'function', function: { name: 'reason' } }
    return 'required'
  }
  return undefined
}

function resolveAnthropicToolChoice(choice: ToolChoiceMode | undefined, fns: Record<string, Handler>): Anthropic.Messages.ToolChoice | undefined {
  if (!choice || choice === 'auto') return undefined
  if (choice === 'required') return { type: 'any' }
  if (choice === 'none') return { type: 'none' }
  if (choice === 'force_reason') {
    if (fns['reason']) return { type: 'tool', name: 'reason' }
    return { type: 'any' }
  }
  return undefined
}

async function openaiRound(target: ApiTarget, items: ChatHistoryItem[], o: PromptOptions): Promise<Round> {
  const client = new OpenAI({ apiKey: target.key || 'none', ...(target.spec.baseUrl ? { baseURL: target.spec.baseUrl } : {}) })
  const fns = o.functions ?? {}
  const tools = Object.entries(fns).map(([name, f]) => ({ type: 'function' as const, function: { name, description: f.description ?? '', parameters: schemaOf(f.params) } }))
  const round: Round = { text: '', thought: '', calls: [], input: 0, output: 0, cached: 0, cacheReported: false, evaluated: null }
  const splitter = new ThinkSplitter()
  const emit = (kind: 'text' | 'thought', text: string) => {
    if (!text) return
    if (kind === 'thought') {
      round.thought += text
      o.onResponseChunk?.({ type: 'segment', segmentType: 'thought', text })
    } else {
      round.text += text
      o.onResponseChunk?.({ text })
    }
  }
  const toolChoice = resolveOpenAiToolChoice(o.toolChoice, fns)
  const stream = await client.chat.completions.create(
    {
      model: target.spec.model,
      messages: openaiMessages(items, new Set(Object.keys(fns)), target.vision === true, target.keepThinking === true),
      stream: true,
      stream_options: { include_usage: true },
      ...(target.local && !target.noCachePrompt ? { cache_prompt: true } : {}),
      ...(tools.length ? { tools } : {}),
      ...(tools.length && toolChoice ? { tool_choice: toolChoice } : {}),
      ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
      ...(o.topP !== undefined ? { top_p: o.topP } : {}),
      ...(o.maxTokens ? { max_tokens: o.maxTokens } : {}),
      ...(o.effort && !target.local ? { reasoning_effort: o.effort } : {}),
      ...(o.extra ?? {})
    },
    { signal: o.signal }
  )
  try {
    for await (const chunk of stream) {
      const t = (chunk as { timings?: Record<string, unknown> }).timings
      if (t) {
        const cacheTokens = num(t.cache_n)
        const promptTokens = num(t.prompt_n)
        const promptMs = num(t.prompt_ms)
        const predictedTokens = num(t.predicted_n)
        const predictedMs = num(t.predicted_ms)
        round.timings = {
          promptTps: num(t.prompt_per_second),
          genTps: num(t.predicted_per_second),
          drafted: num(t.draft_n),
          accepted: num(t.draft_n_accepted),
          cacheTokens,
          promptTokens,
          promptMs,
          predictedTokens,
          predictedMs
        }
        if (cacheTokens !== null) {
          round.cached = cacheTokens
          round.cacheReported = true
        }
        if (promptTokens !== null) round.evaluated = promptTokens
      }
      if (chunk.usage) {
        round.input = chunk.usage.prompt_tokens ?? round.input
        round.output = chunk.usage.completion_tokens ?? round.output
        const cachedDetails = num((chunk.usage as { prompt_tokens_details?: { cached_tokens?: unknown } }).prompt_tokens_details?.cached_tokens)
        if (cachedDetails !== null && !round.cacheReported) {
          round.cached = cachedDetails
          round.cacheReported = true
          if (round.evaluated === null) round.evaluated = Math.max(0, round.input - cachedDetails)
        }
      }
      const delta = chunk.choices[0]?.delta as (OpenAI.Chat.ChatCompletionChunk.Choice.Delta & { reasoning_content?: string | null; reasoning?: string | null }) | undefined
      if (!delta) continue
      const reasoning = delta.reasoning_content ?? delta.reasoning
      if (reasoning) emit('thought', reasoning)
      if (delta.content) splitter.push(delta.content, emit)
      for (const tc of delta.tool_calls ?? []) {
        const call = (round.calls[tc.index] ??= { id: tc.id ?? `call_${tc.index}`, name: '', args: '' })
        if (tc.id) call.id = tc.id
        if (tc.function?.name) call.name += tc.function.name
        if (tc.function?.arguments) call.args += tc.function.arguments
        const sig = (tc as { extra_content?: { google?: { thought_signature?: unknown } } }).extra_content?.google?.thought_signature
        if (typeof sig === 'string' && sig) call.thoughtSignature = sig
        o.onFunctionCallParamsChunk?.({ callIndex: tc.index, functionName: call.name, paramsChunk: tc.function?.arguments ?? '', done: false })
      }
    }
  } catch (err) {
    if (o.signal?.aborted) {
      splitter.flush(emit)
      round.calls = round.calls.filter(Boolean)
      return round
    }
    throw err
  }
  splitter.flush(emit)
  round.calls = round.calls.filter(Boolean)
  return round
}

const EPHEMERAL = { cache_control: { type: 'ephemeral' as const } }

/**
 * Anthropic keeps only what it is told to keep. The end of the prompt is marked so the next one can go on from it, and so is
 * the end of the user's side before that: it looks back a limited number of blocks, and a long reply can be more than that.
 */
function markMessages(messages: Anthropic.Messages.MessageParam[]): Anthropic.Messages.MessageParam[] {
  const marked = new Set(messages.flatMap((m, i) => (m.role === 'user' ? [i] : [])).slice(-2))
  return messages.map((m, i) => {
    if (!marked.has(i) || typeof m.content === 'string') return m
    return { ...m, content: m.content.map((b, at) => (at === m.content.length - 1 ? ({ ...b, ...EPHEMERAL } as AnthropicBlock) : b)) }
  })
}

async function anthropicRound(target: ApiTarget, items: ChatHistoryItem[], o: PromptOptions): Promise<Round> {
  const client = new Anthropic({ apiKey: target.key || 'none', ...(target.spec.baseUrl ? { baseURL: target.spec.baseUrl } : {}) })
  const fns = o.functions ?? {}
  const tools = Object.entries(fns).map(([name, f]) => ({ name, description: f.description ?? '', input_schema: schemaOf(f.params) as Anthropic.Messages.Tool.InputSchema }))
  const { system, messages } = anthropicMessages(items, new Set(Object.keys(fns)))
  const round: Round = { text: '', thought: '', calls: [], input: 0, output: 0, cached: 0, cacheReported: false, evaluated: null }
  const byBlock = new Map<number, number>()
  const thinking = o.effort && o.budgets?.thoughtTokens ? Math.max(1024, o.budgets.thoughtTokens) : 0
  const toolChoice = resolveAnthropicToolChoice(o.toolChoice, fns)
  const stream = await client.messages.create(
    {
      model: target.spec.model,
      max_tokens: thinking ? Math.max(o.maxTokens || DEFAULT_MAX_TOKENS, thinking + 1024) : o.maxTokens || DEFAULT_MAX_TOKENS,
      messages: o.cachePrefix ? markMessages(messages) : messages,
      stream: true,
      ...(system ? { system: o.cachePrefix ? [{ type: 'text' as const, text: system, ...EPHEMERAL }] : system } : {}),
      ...(tools.length ? { tools } : {}),
      ...(tools.length && toolChoice ? { tool_choice: toolChoice } : {}),
      ...(thinking ? { thinking: { type: 'enabled' as const, budget_tokens: thinking } } : o.temperature !== undefined ? { temperature: Math.min(1, o.temperature) } : {})
    },
    { signal: o.signal }
  )
  try {
    for await (const ev of stream) {
      if (ev.type === 'message_start') {
        const u = ev.message.usage as { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } | undefined
        const fresh = u?.input_tokens ?? 0
        const cacheRead = u?.cache_read_input_tokens ?? 0
        const cacheWrite = u?.cache_creation_input_tokens ?? 0
        round.input = fresh + cacheRead + cacheWrite
        if (cacheRead > 0 || cacheWrite > 0) {
          round.cached = cacheRead
          round.cacheReported = true
          round.evaluated = fresh + cacheWrite
        }
      } else if (ev.type === 'message_delta') round.output = ev.usage?.output_tokens ?? round.output
      else if (ev.type === 'content_block_start' && ev.content_block.type === 'tool_use') {
        byBlock.set(ev.index, round.calls.length)
        round.calls.push({ id: ev.content_block.id, name: ev.content_block.name, args: '' })
      } else if (ev.type === 'content_block_delta') {
        const d = ev.delta
        if (d.type === 'text_delta') {
          round.text += d.text
          o.onResponseChunk?.({ text: d.text })
        } else if (d.type === 'thinking_delta') {
          round.thought += d.thinking
          o.onResponseChunk?.({ type: 'segment', segmentType: 'thought', text: d.thinking })
        } else if (d.type === 'input_json_delta') {
          const at = byBlock.get(ev.index)
          if (at === undefined) continue
          const call = round.calls[at]
          call.args += d.partial_json
          o.onFunctionCallParamsChunk?.({ callIndex: at, functionName: call.name, paramsChunk: d.partial_json, done: false })
        }
      }
    }
  } catch (err) {
    if (o.signal?.aborted) return round
    throw err
  }
  return round
}

const GOOGLE_BUDGET = new Map<NonNullable<ApiSampling['effort']>, number>([
  ['minimal', 512],
  ['low', 1024],
  ['medium', 8192],
  ['high', 24576],
  ['xhigh', 32768]
])

const GOOGLE_LEVEL = new Map<NonNullable<ApiSampling['effort']>, string>([
  ['minimal', 'MINIMAL'],
  ['low', 'LOW'],
  ['medium', 'MEDIUM'],
  ['high', 'HIGH'],
  ['xhigh', 'HIGH']
])

interface GoogleContent {
  role: 'user' | 'model'
  parts: Record<string, unknown>[]
}

function googleMessages(items: ChatHistoryItem[], known: Set<string>, vision: boolean): { system: string; contents: GoogleContent[] } {
  const system: string[] = []
  const contents: GoogleContent[] = []
  const push = (role: 'user' | 'model', part: Record<string, unknown>) => {
    const last = contents[contents.length - 1]
    if (last && last.role === role) last.parts.push(part)
    else contents.push({ role, parts: [part] })
  }
  for (const item of items) {
    if (item.type === 'system') {
      if (item.text) system.push(typeof item.text === 'string' ? item.text : String(item.text))
      continue
    }
    if (item.type === 'user') {
      if (item.text) push('user', { text: item.text })
      if (vision) {
        for (const ref of imagesIn(item)) {
          const img = imageBytes(ref)
          if (img) push('user', { inlineData: { mimeType: img.mime, data: img.data } })
        }
      }
      continue
    }
    let toolResponses: Record<string, unknown>[] = []
    const flushResponses = () => {
      for (const p of toolResponses) push('user', p)
      toolResponses = []
    }
    for (const r of item.response) {
      if (typeof r === 'string') {
        if (toolResponses.length) flushResponses()
        if (r) push('model', { text: r })
      } else if (r.type === 'functionCall') {
        if (known.has(r.name)) {
          if (r.startsNewChunk) flushResponses()
          const args =r.params && typeof r.params === 'object' && !Array.isArray(r.params) ? r.params : {}
          push('model', {
            functionCall: { name: r.name, args },
            ...(r.thoughtSignature ? { thoughtSignature: r.thoughtSignature } : {})
          })
          toolResponses.push({ functionResponse: { name: r.name, response: { output: resultText(r.result) } } })
        } else {
          flushResponses()
          push('user', { text: `[${r.name}] ${resultText(r.result)}` })
        }
      }
    }
    flushResponses()
  }
  if (!contents.length || contents[0].role === 'model') contents.unshift({ role: 'user', parts: [{ text: '(continue)' }] })
  return { system: system.join('\n\n'), contents }
}

function googleThinkingConfig(model: string, effort: PromptOptions['effort']): Record<string, unknown> | undefined {
  if (!effort) return undefined
  if (/^gemini-2\.5/i.test(model)) return { thinkingBudget: GOOGLE_BUDGET.get(effort) ?? 1024, includeThoughts: true }
  if (/^gemini-[3-9]/i.test(model)) return { thinkingLevel: GOOGLE_LEVEL.get(effort) ?? 'LOW', includeThoughts: true }
  return undefined
}

function googleToolConfig(choice: ToolChoiceMode | undefined, fns: Record<string, Handler>): Record<string, unknown> | undefined {
  if (!choice || choice === 'auto') return undefined
  if (choice === 'none') return { functionCallingConfig: { mode: 'NONE' } }
  if (choice === 'force_reason' && fns['reason']) return { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['reason'] } }
  return { functionCallingConfig: { mode: 'ANY' } }
}

async function googleRound(target: ApiTarget, items: ChatHistoryItem[], o: PromptOptions): Promise<Round> {
  const key = target.key?.trim()
  if (!key) throw Object.assign(new Error('Google Gemini requires an API key from Google AI Studio.'), { status: 401 })
  const base = normalizeGoogleBase(target.spec.baseUrl)
  const model = target.spec.model.replace(/^models\//i, '')
  const url = `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
  const fns = o.functions ?? {}
  const { system, contents } = googleMessages(items, new Set(Object.keys(fns)), target.vision === true)
  const declarations = Object.entries(fns).map(([name, f]) => ({
    name,
    description: f.description ?? '',
    parametersJsonSchema: schemaOf(f.params)
  }))
  const thinkingConfig = googleThinkingConfig(model, o.effort)
  const toolConfig = declarations.length ? googleToolConfig(o.toolChoice, fns) : undefined
  const generationConfig: Record<string, unknown> = {
    ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
    ...(o.topP !== undefined ? { topP: o.topP } : {}),
    ...(o.maxTokens ? { maxOutputTokens: o.maxTokens } : {}),
    ...(thinkingConfig ? { thinkingConfig } : {})
  }
  const body: Record<string, unknown> = {
    contents,
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    ...(declarations.length ? { tools: [{ functionDeclarations: declarations }] } : {}),
    ...(toolConfig ? { toolConfig } : {}),
    ...(Object.keys(generationConfig).length ? { generationConfig } : {})
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: o.signal
  })
  if (!res.ok) throw await readHttpError(res)

  const round: Round = { text: '', thought: '', calls: [], input: 0, output: 0, cached: 0, cacheReported: false, evaluated: null }
  const reader = res.body?.getReader()
  if (!reader) return round
  const decoder = new TextDecoder()
  let buffer = ''

  const handlePayload = (payload: string) => {
    const trimmed = payload.trim()
    if (!trimmed || trimmed === '[DONE]') return
    const dataChunk = JSON.parse(trimmed) as {
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; cachedContentTokenCount?: number }
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string
            thought?: boolean
            thoughtSignature?: string
            functionCall?: { id?: string; name?: string; args?: Record<string, unknown> }
          }>
        }
      }>
    }
    if (dataChunk.usageMetadata) {
      if (typeof dataChunk.usageMetadata.promptTokenCount === 'number') round.input = dataChunk.usageMetadata.promptTokenCount
      if (typeof dataChunk.usageMetadata.cachedContentTokenCount === 'number') {
        round.cached = dataChunk.usageMetadata.cachedContentTokenCount
        round.cacheReported = true
        round.evaluated = Math.max(0, round.input - round.cached)
      }
      const cand = dataChunk.usageMetadata.candidatesTokenCount ?? 0
      const th = dataChunk.usageMetadata.thoughtsTokenCount ?? 0
      if (cand || th) round.output = cand + th
    }
    for (const part of dataChunk.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought && typeof part.text === 'string' && part.text) {
        round.thought += part.text
        o.onResponseChunk?.({ type: 'segment', segmentType: 'thought', text: part.text })
      } else if (typeof part.text === 'string' && part.text) {
        round.text += part.text
        o.onResponseChunk?.({ text: part.text })
      }
      if (part.functionCall?.name) {
        round.calls.push({
          id: part.functionCall.id || `call_${round.calls.length}`,
          name: part.functionCall.name,
          args: JSON.stringify(part.functionCall.args ?? {}),
          ...(typeof part.thoughtSignature === 'string' && part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {})
        })
      }
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('data:')) handlePayload(line.slice(5))
      }
    }
    if (buffer.startsWith('data:')) handlePayload(buffer.slice(5))
  } catch (err) {
    if (o.signal?.aborted) return round
    throw err
  }
  return round
}

const ROUND_HANDLERS = new Map<RemoteApi, (target: ApiTarget, items: ChatHistoryItem[], o: PromptOptions) => Promise<Round>>([
  ['openai', openaiRound],
  ['anthropic', anthropicRound],
  ['google', googleRound]
])

async function listGoogleModels(baseUrl: string | null, key: string | null): Promise<RemoteModelInfo[]> {
  const cleanKey = key?.trim()
  if (!cleanKey) throw Object.assign(new Error('Enter a Google Gemini API key before fetching models.'), { status: 401 })
  const base = normalizeGoogleBase(baseUrl)
  type RawGoogleModel = {
    name?: string
    displayName?: string
    description?: string
    inputTokenLimit?: number
    outputTokenLimit?: number
    thinking?: boolean
    supportedGenerationMethods?: string[]
  }
  const collected: RemoteModelInfo[] = []
  let pageToken: string | undefined
  for (let page = 0; page < 10; page++) {
    const qs = new URLSearchParams({ pageSize: '1000' })
    if (pageToken) qs.set('pageToken', pageToken)
    const res = await fetch(`${base}/models?${qs.toString()}`, { headers: { 'x-goog-api-key': cleanKey } })
    if (!res.ok) throw await readHttpError(res)
    const body = (await res.json()) as { models?: RawGoogleModel[]; nextPageToken?: string }
    for (const m of body.models ?? []) {
      const methods = m.supportedGenerationMethods
      const supportsChat = !methods || methods.includes('generateContent')
      const supportsPredict = Boolean(methods?.includes('predict') || methods?.includes('generateImages'))
      if (!supportsChat && !supportsPredict) continue
      const id = (m.name ?? '').replace(/^models\//, '').trim()
      if (!id) continue
      const category = !supportsChat && supportsPredict ? ('image' as const) : classifyRemoteModel(id, m.thinking)
      collected.push({
        id,
        ...(m.displayName ? { label: m.displayName } : {}),
        ...(m.description ? { description: m.description } : {}),
        ...(typeof m.inputTokenLimit === 'number' && m.inputTokenLimit > 0 ? { context: m.inputTokenLimit } : {}),
        ...(typeof m.outputTokenLimit === 'number' && m.outputTokenLimit > 0 ? { outputLimit: m.outputTokenLimit } : {}),
        ...(typeof m.thinking === 'boolean' ? { thinking: m.thinking } : {}),
        category
      })
    }
    pageToken = body.nextPageToken
    if (!pageToken) break
  }
  return sortRemoteModels(collected)
}

async function listAnthropicModels(baseUrl: string | null, key: string | null): Promise<RemoteModelInfo[]> {
  const cleanKey = key?.trim()
  if (!cleanKey) throw Object.assign(new Error('Enter an Anthropic API key before fetching models.'), { status: 401 })
  const base = (baseUrl || remoteApiMeta('anthropic').defaultBaseUrl).replace(/\/+$/, '')
  const res = await fetch(`${base}/v1/models?limit=1000`, {
    headers: { 'x-api-key': cleanKey, 'anthropic-version': '2023-06-01' }
  })
  if (!res.ok) throw await readHttpError(res)
  const body = (await res.json()) as { data?: Array<{ id?: string; display_name?: string }> }
  return sortRemoteModels(
    (body.data ?? [])
      .filter((m) => Boolean(m.id))
      .map((m) => ({
        id: m.id!,
        ...(m.display_name ? { label: m.display_name } : {}),
        category: classifyRemoteModel(m.id!)
      }))
  )
}

async function listOpenAiModels(baseUrl: string | null, key: string | null): Promise<RemoteModelInfo[]> {
  const client = new OpenAI({ apiKey: key || 'none', ...(baseUrl ? { baseURL: baseUrl } : {}) })
  const list = await client.models.list()
  return sortRemoteModels(
    list.data
      .filter((m) => Boolean(m.id))
      .map((m) => {
        const extra = m as unknown as Record<string, unknown>
        const label = typeof extra.name === 'string' && extra.name !== m.id ? extra.name : undefined
        const description = typeof extra.description === 'string' ? extra.description : undefined
        const ctx = num(extra.context_length) ?? num(extra.max_context_length) ?? undefined
        const arch = extra.architecture && typeof extra.architecture === 'object' ? (extra.architecture as Record<string, unknown>) : null
        const outModalities = Array.isArray(arch?.output_modalities) ? arch.output_modalities : []
        const modalityStr = typeof arch?.modality === 'string' ? arch.modality : ''
        const outputsImage = outModalities.some((x) => x === 'image') || /->.*image/i.test(modalityStr)
        return {
          id: m.id,
          ...(label ? { label } : {}),
          ...(description ? { description } : {}),
          ...(ctx ? { context: ctx } : {}),
          category: outputsImage ? ('image' as const) : classifyRemoteModel(m.id)
        }
      })
  )
}

const MODEL_LISTERS = new Map<RemoteApi, (baseUrl: string | null, key: string | null) => Promise<RemoteModelInfo[]>>([
  ['google', listGoogleModels],
  ['anthropic', listAnthropicModels],
  ['openai', listOpenAiModels]
])

export async function listRemoteModels(target: { spec: Pick<RemoteSpec, 'api' | 'baseUrl'>; key: string | null }): Promise<RemoteModelInfo[]> {
  const lister = MODEL_LISTERS.get(target.spec.api) ?? listOpenAiModels
  return lister(target.spec.baseUrl, target.key)
}

export interface TurnCacheMetrics {
  rounds: number
  firstPrompt: number
  firstCached: number
  firstEvaluated: number
  totalPrompt: number
  totalCached: number
  totalEvaluated: number
  promptMs: number
  predictedMs: number
  predictedTokens: number
  exact: boolean
}

function emptyTurnMetrics(): TurnCacheMetrics {
  return {
    rounds: 0,
    firstPrompt: 0,
    firstCached: 0,
    firstEvaluated: 0,
    totalPrompt: 0,
    totalCached: 0,
    totalEvaluated: 0,
    promptMs: 0,
    predictedMs: 0,
    predictedTokens: 0,
    exact: false
  }
}

/** Messages that start with different kinds of text, so no two share a first token. */
const NEXT_MESSAGE_STARTS = ['Hello', '7', '"']

/** The tokens every one of these prompts starts with. */
function sharedStart(prompts: number[][]): number[] {
  const [first, ...rest] = prompts
  const end = first.findIndex((token, i) => rest.some((p) => p[i] !== token))
  return end < 0 ? first : first.slice(0, end)
}

export class ApiChat {
  disposed = false
  capped = false
  timings: ServerTimings | null = null
  turnMetrics: TurnCacheMetrics = emptyTurnMetrics()
  private items: ChatHistoryItem[]
  readonly usage = { input: 0, output: 0 }
  used = 0

  constructor(
    private targetSource: ApiTarget | (() => ApiTarget),
    systemPrompt: string
  ) {
    this.items = systemPrompt ? [{ type: 'system', text: systemPrompt }] : []
  }

  private resolveTarget(): ApiTarget {
    return typeof this.targetSource === 'function' ? this.targetSource() : this.targetSource
  }

  get contextSize(): number {
    return this.resolveTarget().contextSize
  }

  get local(): boolean {
    return this.resolveTarget().local === true
  }

  getChatHistory(): ChatHistoryItem[] {
    return structuredClone(this.items)
  }

  setChatHistory(history: ChatHistoryItem[]): void {
    this.items = structuredClone(history)
  }

  dispose(): void {
    this.disposed = true
  }

  /**
   * Has the local model read this chat up to where the user's next message starts, and not a token further, writing nothing
   * and changing nothing here. The template is given messages that start differently, because only what they share is sure to
   * be in the real prompt: a model that cannot cut its cache back would lose everything over one wrong token at the end.
   */
  async warm(o: { functions?: Record<string, Handler>; extra?: Record<string, unknown>; signal?: AbortSignal } = {}): Promise<{ cachedTokens: number; evaluatedTokens: number }> {
    const target = this.resolveTarget()
    if (!target.local || !target.spec.baseUrl) {
      throw new Error('Manual cache warming is only available for local models running on llama-server.')
    }
    const fns = o.functions ?? {}
    const tools = Object.entries(fns).map(([name, f]) => ({
      type: 'function' as const,
      function: { name, description: f.description ?? '', parameters: schemaOf(f.params) }
    }))
    if (!this.items.length) return { cachedTokens: 0, evaluatedTokens: 0 }
    const base = target.spec.baseUrl.replace(/\/+$/, '')
    const post = async <T>(url: string, body: Record<string, unknown>): Promise<T> => {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(target.key ? { Authorization: `Bearer ${target.key}` } : {})
        },
        body: JSON.stringify(body),
        signal: o.signal
      })
      if (!res.ok) throw friendly(await readHttpError(res), target)
      return (await res.json()) as T
    }
    const bodyFor = (items: ChatHistoryItem[]): Record<string, unknown> => ({
      model: target.spec.model,
      messages: openaiMessages(items, new Set(Object.keys(fns)), target.vision === true, target.keepThinking === true),
      ...(tools.length ? { tools } : {}),
      ...(o.extra ?? {})
    })
    type Warmed = { timings?: Record<string, unknown>; usage?: { prompt_tokens?: number } }
    let json: Warmed
    if (target.vision === true && this.items.some((i) => i.type === 'user' && i.images?.length)) {
      // Pictures only go in with the chat itself, never as tokens.
      json = await post<Warmed>(`${base}/chat/completions`, { ...bodyFor(this.items), stream: false, n_predict: 1, max_tokens: 1, cache_prompt: true })
    } else {
      const root = base.replace(/\/v1$/, '')
      const prompts: number[][] = []
      for (const start of NEXT_MESSAGE_STARTS) {
        const { prompt } = await post<{ prompt: string }>(`${root}/apply-template`, bodyFor([...this.items, { type: 'user', text: start }]))
        prompts.push((await post<{ tokens: number[] }>(`${root}/tokenize`, { content: prompt, add_special: true, parse_special: true })).tokens)
      }
      const shared = sharedStart(prompts)
      if (!shared.length) return { cachedTokens: 0, evaluatedTokens: 0 }
      json = await post<Warmed>(`${root}/completion`, { prompt: shared, n_predict: 0, cache_prompt: true, stream: false })
    }
    const t = json.timings
    const rawCache = num(t?.cache_n)
    const rawPrompt = num(t?.prompt_n)
    const usagePrompt = num(json?.usage?.prompt_tokens) ?? 0
    const evaluatedTokens = rawPrompt ?? Math.max(0, usagePrompt - (rawCache ?? 0))
    const total = Math.max(usagePrompt, (rawCache ?? 0) + evaluatedTokens)
    const cachedTokens = rawCache !== null ? rawCache : Math.max(0, total - evaluatedTokens)
    if (total > 0) this.used = total
    if (t) {
      const timings: ServerTimings = {
        promptTps: num(t.prompt_per_second),
        genTps: num(t.predicted_per_second),
        drafted: num(t.draft_n),
        accepted: num(t.draft_n_accepted),
        cacheTokens: cachedTokens,
        promptTokens: evaluatedTokens,
        promptMs: num(t.prompt_ms),
        predictedTokens: num(t.predicted_n),
        predictedMs: num(t.predicted_ms)
      }
      this.timings = timings
      target.onTimings?.(timings)
    }
    return { cachedTokens, evaluatedTokens }
  }

  private async round(o: PromptOptions): Promise<Round> {
    const target = this.resolveTarget()
    try {
      const handler = ROUND_HANDLERS.get(target.spec.api) ?? openaiRound
      const r = await handler(target, this.items, o)
      const fallbackPrompt = estimate(this.items) + (o.functions ? estimate(o.functions) : 0)
      const serverPrompt = Math.max(r.input, r.cached + (r.evaluated ?? 0))
      const totalPrompt = serverPrompt > 0 ? serverPrompt : fallbackPrompt
      const derivedCached = !r.cacheReported && r.evaluated !== null && totalPrompt > r.evaluated ? totalPrompt - r.evaluated : r.cached
      const hasExact = r.cacheReported || r.evaluated !== null || derivedCached > 0
      const cached = hasExact ? Math.min(totalPrompt, Math.max(0, derivedCached)) : 0
      const evaluated = r.evaluated !== null ? r.evaluated : Math.max(0, totalPrompt - cached)
      const output = r.output || estimate(r.text + r.thought + r.calls.map((c) => c.args).join(''))
      this.usage.input += totalPrompt
      this.usage.output += output
      this.used = serverPrompt > 0 ? totalPrompt + output : Math.max(this.used, totalPrompt + output)
      const m = this.turnMetrics
      if (m.rounds === 0) {
        m.firstPrompt = totalPrompt
        m.firstCached = cached
        m.firstEvaluated = evaluated
      }
      m.rounds += 1
      m.totalPrompt += totalPrompt
      m.totalCached += cached
      m.totalEvaluated += evaluated
      if (hasExact) m.exact = true
      if (r.timings) {
        if (r.timings.promptMs !== null && r.timings.promptMs !== undefined) m.promptMs += r.timings.promptMs
        if (r.timings.predictedMs !== null && r.timings.predictedMs !== undefined) m.predictedMs += r.timings.predictedMs
        if (r.timings.predictedTokens !== null && r.timings.predictedTokens !== undefined) m.predictedTokens += r.timings.predictedTokens
        this.timings = r.timings
        target.onTimings?.(r.timings)
      }
      return r
    } catch (err) {
      if (o.signal?.aborted) return { text: '', thought: '', calls: [], input: 0, output: 0, cached: 0, cacheReported: false, evaluated: null }
      throw friendly(err, target)
    }
  }

  async prompt(text: string, o: PromptOptions = {}): Promise<string> {
    this.items.push({ type: 'user', text, ...(o.images?.length ? { images: o.images } : {}) } as ChatHistoryItem)
    let reply: ChatModelResponse = { type: 'model', response: [] }
    this.items.push(reply)
    const fns = o.functions ?? {}
    let finalText = ''
    this.capped = false
    this.timings = null
    this.turnMetrics = emptyTurnMetrics()
    let forceNoTools = false
    for (let i = 0; !o.signal?.aborted; i++) {
      if (o.maxRounds && i >= o.maxRounds) {
        this.capped = true
        break
      }
      const roundOpts = forceNoTools
        ? { ...o, toolChoice: 'none' as const }
        : i === 0
          ? o
          : o.toolChoice && o.toolChoice !== 'auto'
            ? { ...o, toolChoice: 'auto' as const }
            : o
      const r = await this.round(roundOpts)
      if (r.thought) reply.response.push({ type: 'segment', segmentType: 'thought', text: r.thought, ended: true } satisfies ChatModelSegment)
      if (r.text) {
        reply.response.push(r.text)
        finalText += r.text
      }
      if (o.signal?.aborted) {
        cleanupAbortedReply(this.items, reply)
        break
      }
      if (!r.calls.length) break
      r.calls.forEach((c, index) => o.onFunctionCallParamsChunk?.({ callIndex: index, functionName: c.name, paramsChunk: '', done: true }))
      let allBlocked = true
      const outcomes: { terminal?: ToolTerminal; failed: boolean }[] = []
      for (const [index, call] of r.calls.entries()) {
        let params: unknown = {}
        let result: unknown
        let failed = false
        try {
          params = call.args.trim() ? JSON.parse(call.args) : {}
        } catch (err) {
          noteFailure(err, 'models', `Model returned invalid JSON arguments for ${call.name}`)
          result = `The arguments for ${call.name} were not valid JSON. Call it again with valid JSON.`
          failed = true
        }
        const fn = fns[call.name]
        if (result === undefined) {
          if (!fn) {
            result = `There is no tool called ${call.name}.`
            failed = true
          } else {
            try {
              result = await fn.handler(params)
            } catch (err) {
              result = `Error: ${err instanceof Error ? err.message : String(err)}`
              failed = true
            }
          }
        }
        if (typeof result === 'string' && /^(error|blocked):/i.test(result.trimStart())) failed = true
        if (typeof result !== 'string' || !result.startsWith('Blocked:')) allBlocked = false
        outcomes.push({ terminal: fn?.terminal, failed })

        reply.response.push({
          type: 'functionCall',
          name: call.name,
          description: fn?.description,
          params,
          result,
          ...(index === 0 ? { startsNewChunk: true } : {}),
          ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {})
        } satisfies ChatModelFunctionCall)
        if (o.signal?.aborted) break
      }
      if (allBlocked) forceNoTools = true
      const shown = o.takeImages?.() ?? []
      if (shown.length) {
        this.items.push(imageItem(shown))
        reply = { type: 'model', response: [] }
        this.items.push(reply)
      } else if (shouldStopAfterCalls(outcomes, finalText.trim().length > 0)) {
        break
      }
    }
    return finalText
  }
}

export async function apiComplete(target: ApiTarget, system: string, prompt: string, o: ApiSampling & { signal?: AbortSignal }): Promise<{ text: string; thought: string }> {
  const chat = new ApiChat(target, system)
  let thought = ''
  const text = await chat.prompt(prompt, { ...o, onResponseChunk: (c) => (c.type === 'segment' ? (thought += c.text) : undefined) })
  return { text, thought }
}

export async function apiTest(target: ApiTarget): Promise<string> {
  const { text } = await apiComplete(target, 'Reply with one short sentence.', 'Say hello.', { maxTokens: 64 })
  return text.trim() || '(an empty reply, but it answered)'
}

function isDedicatedImageOnlyModel(model: string): boolean {
  return /(^|\/)(gpt-image|dall-e|imagen|flux|stable[-_]?diffusion|sdxl|sd3|ideogram|recraft|seedream|midjourney|riverflow|black-forest-labs)/i.test(model)
}

export async function apiProbe(target: ApiTarget): Promise<{ ok: boolean; reply?: string; error?: string; models: RemoteModelInfo[] }> {
  const imageTarget = isImageModel({ remote: target.spec })
  if (imageTarget && isDedicatedImageOnlyModel(target.spec.model)) {
    try {
      const models = await listRemoteModels(target)
      const norm = target.spec.model.replace(/^models\//i, '').trim().toLowerCase()
      const found = models.some((m) => m.id.toLowerCase() === norm)
      return {
        ok: true,
        reply: found
          ? `Authenticated — "${target.spec.model}" is listed on this endpoint. Ready for Image Generator and generate_image.`
          : `API key authenticated (${models.length} models listed). Image-only models do not answer chat probes — test rendering in Image Generator or via generate_image.`,
        models
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err), models: [] }
    }
  }
  const [testRes, listRes] = await Promise.allSettled([apiTest(target), listRemoteModels(target)])
  const models = listRes.status === 'fulfilled' ? listRes.value : []
  if (listRes.status === 'rejected') noteFailure(listRes.reason, 'models', 'Could not list remote models while probing')
  if (testRes.status === 'fulfilled') return { ok: true, reply: testRes.value, models }
  if (imageTarget && listRes.status === 'fulfilled') {
    const norm = target.spec.model.replace(/^models\//i, '').trim().toLowerCase()
    const found = models.some((m) => m.id.toLowerCase() === norm)
    return {
      ok: true,
      reply: found
        ? `Authenticated — image model "${target.spec.model}" is listed on this endpoint. Ready for Image Generator and generate_image.`
        : `API key authenticated (${models.length} models listed). This image model does not answer text chat probes — try rendering in Image Generator or via generate_image.`,
      models
    }
  }
  const err = testRes.reason
  return { ok: false, error: err instanceof Error ? err.message : String(err), models }
}
