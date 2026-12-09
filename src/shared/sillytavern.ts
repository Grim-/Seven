import { toId } from './ids'
import type { ModelConfig, ParamValue, SamplingOverrides } from './types'
import { cleanKnowledge, type WorldKnowledge } from './worldKnowledge'
import { cleanStText, stReadableText, stShown } from './stText'
import type { StCard } from './stCard'

/**
 * Reading SillyTavern presets. ST keeps a character's settings in several separate files — samplers,
 * context template, instruct template, system prompt, reasoning — and a "master export" that holds
 * all of them at once. Each one lands somewhere different in Seven, so each is read on its own.
 */
export type StSectionKind = 'sampling' | 'chat_completion' | 'context' | 'instruct' | 'sysprompt' | 'reasoning' | 'lorebook'

/**
 * One prompt out of ST's prompt manager, cleaned. Each one is its own thing, so each becomes its own
 * page: imported text never goes straight into an agent's own system prompt, only as a link to its page.
 */
export interface StPrompt {
  id: string
  name: string
  text: string
  /** Whether it is made at all. */
  use: 'page' | 'skip'
  /** Put a link to its page in the agent's prompt. Off for a prompt the preset had switched off. */
  link: boolean
  /** The folder its page is made in, its own so one prompt can go somewhere else. */
  folder: string
}

export interface StMapping {
  /** What ST calls it. */
  from: string
  /** What it is in Seven, or null when nothing here holds it. */
  to: string | null
  value: string
  /** The start of the text it carries, so a field can be read before it is imported. */
  preview?: string
  /** Why it could not come across, when it could not. */
  skipped?: string
}

export interface StSection {
  kind: StSectionKind
  /** The preset's own name, as ST saved it. */
  name: string
  /** Where it came from, for a file holding several sections. */
  source: string
  mappings: StMapping[]
  /** Model settings this section sets, by Seven's own param keys. */
  config: ModelConfig
  /** The six settings an agent keeps itself. */
  sampling: SamplingOverrides
  /** A chat template this section builds, for a model that has none of its own. */
  template: string | null
  /** Lorebook entries this section carries, ready for a world's knowledge. */
  knowledge: WorldKnowledge[]
  /** Ids of lorebook entries the user left out in the importer. */
  knowledgeOff?: string[]
  /** The preset's own prompts, each one its own page unless you say otherwise. */
  prompts: StPrompt[]
  /** The folder those pages are made in. */
  folder: string
  raw: Record<string, unknown>
}

/** Picked as the agent target to make a new agent from the section instead of changing one. */
export const ST_NEW_AGENT = '__new__'

/** Where one section of a preset lands. */
export interface StTargetInput {
  modelId: string | null
  /** An agent's id, `ST_NEW_AGENT`, or null for none. */
  agentId: string | null
  /** What a new agent is called. */
  newName: string
  worldId: string | null
  /** Write the instruct template as the model's chat template. */
  template: boolean
  /** What happens to the agent's own system prompt: the preset's page links are added, replace it, or leave it alone. */
  prompt: 'replace' | 'append' | 'keep'
}

/** One section to import, with where it goes. */
export interface StPresetImport {
  name: string
  prompts: StPrompt[]
  config: ModelConfig
  sampling: SamplingOverrides
  template: string | null
  knowledge: WorldKnowledge[]
  target: StTargetInput
}

export interface StPresetImported {
  /** What changed, one line each. */
  done: string[]
  pages: { id: string; title: string }[]
  agentId: string | null
}

/** A character card to import as a sheet, with its picture when it came as a PNG. */
export interface StCardImport {
  card: StCard
  image: { name: string; base64: string } | null
  /** A world to put the card's lorebook in, as that world's knowledge. */
  worldId: string | null
}

export interface StFile {
  source: string
  sections: StSection[]
  /** Set when the file is not a SillyTavern preset at all. */
  error?: string
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const on = (v: unknown): boolean => v === true

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/** One ST sampler field and where it goes. `to` null means Seven has no home for it. */
interface SamplerRule {
  st: string
  to: string | null
  /** Which side of Seven takes it: a model setting, or one of the agent's own six. */
  side?: 'config' | 'both'
  label?: string
  skipped?: string
  map?: (value: number) => number
}

const SAMPLERS: readonly SamplerRule[] = [
  { st: 'temp', to: 'temperature', side: 'both' },
  { st: 'temperature', to: 'temperature', side: 'both' },
  { st: 'top_p', to: 'topP', side: 'both' },
  { st: 'top_k', to: 'topK', side: 'both' },
  { st: 'min_p', to: 'minP', side: 'both' },
  { st: 'typical_p', to: 'typicalP' },
  { st: 'typical', to: 'typicalP' },
  { st: 'top_n_sigma', to: 'topNSigma' },
  { st: 'nsigma', to: 'topNSigma' },
  { st: 'rep_pen', to: 'repeatPenalty', side: 'both' },
  { st: 'repetition_penalty', to: 'repeatPenalty', side: 'both' },
  { st: 'rep_pen_range', to: 'penaltyTokens' },
  { st: 'repetition_penalty_range', to: 'penaltyTokens' },
  { st: 'freq_pen', to: 'frequencyPenalty' },
  { st: 'frequency_penalty', to: 'frequencyPenalty' },
  { st: 'presence_pen', to: 'presencePenalty' },
  { st: 'presence_penalty', to: 'presencePenalty' },
  { st: 'dry_multiplier', to: 'dryStrength' },
  { st: 'dry_base', to: 'dryBase' },
  { st: 'dry_allowed_length', to: 'dryAllowedLength' },
  { st: 'dry_penalty_last_n', to: 'dryWindow' },
  { st: 'xtc_threshold', to: 'xtcThreshold' },
  { st: 'xtc_probability', to: 'xtcProbability' },
  { st: 'mirostat_mode', to: 'mirostat' },
  { st: 'mirostat', to: 'mirostat' },
  { st: 'mirostat_tau', to: 'mirostatEnt' },
  { st: 'mirostat_eta', to: 'mirostatLr' },
  { st: 'dynatemp_exponent', to: 'dynatempExp' },
  { st: 'genamt', to: 'maxTokens', side: 'both' },
  { st: 'max_length', to: 'maxTokens', side: 'both' },
  { st: 'max_tokens', to: 'maxTokens', side: 'both' },
  { st: 'openai_max_tokens', to: 'maxTokens', side: 'both' },
  { st: 'openai_max_context', to: 'contextSize' },
  { st: 'seed', to: 'seed' },
  { st: 'rep_pen_slope', to: null, skipped: 'llama.cpp has no penalty slope.' },
  { st: 'smoothing_factor', to: null, skipped: 'Quadratic sampling is not in llama.cpp.' },
  { st: 'smoothing_curve', to: null, skipped: 'Quadratic sampling is not in llama.cpp.' },
  { st: 'tfs', to: null, skipped: 'Tail-free sampling was dropped from llama.cpp.' },
  { st: 'top_a', to: null, skipped: 'Top-A is not in llama.cpp.' },
  { st: 'epsilon_cutoff', to: null, skipped: 'Not in llama.cpp.' },
  { st: 'eta_cutoff', to: null, skipped: 'Not in llama.cpp.' },
  { st: 'encoder_rep_pen', to: null, skipped: 'Not in llama.cpp.' },
  { st: 'no_repeat_ngram_size', to: null, skipped: 'Not in llama.cpp.' },
  { st: 'guidance_scale', to: null, skipped: 'CFG needs a negative prompt Seven does not keep.' },
  { st: 'temperature_last', to: null, skipped: 'Set the order in Sampler order instead.' },
  { st: 'skew', to: null, skipped: 'Not in llama.cpp.' }
]


/** ST's own names for the prompts it builds in, so an import does not make a page called "charDescription". */
const ST_PROMPT_NAMES: Record<string, string> = {
  main: 'Main Prompt',
  nsfw: 'NSFW Prompt',
  jailbreak: 'Jailbreak',
  enhanceDefinitions: 'Enhance Definitions',
  charDescription: 'Character Description',
  charPersonality: 'Character Personality',
  scenario: 'Scenario',
  personaDescription: 'Persona Description',
  worldInfoBefore: 'World Info (before)',
  worldInfoAfter: 'World Info (after)',
  dialogueExamples: 'Dialogue Examples',
  chatHistory: 'Chat History'
}

const UUIDISH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * A name a page can be called. ST writes identifiers like `charDescription` or a bare uuid, so those
 * become words; anything that is only punctuation or an id falls back to the name given.
 */
export function stTitle(raw: string, fallback: string): string {
  const text = raw.trim()
  if (!text || UUIDISH.test(text)) return fallback
  const known = ST_PROMPT_NAMES[text]
  if (known) return known
  const words = text
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!words) return fallback
  return words
    .split(' ')
    .map((w) => (w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
    .slice(0, 80)
}

/** ST writes its sampler order as names Seven passes straight to llama-server. */
function samplerOrder(raw: Record<string, unknown>): string | null {
  const list = raw.samplers ?? raw.sampler_priority
  if (!Array.isArray(list)) return null
  const names = list.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
  return names.length ? names.join(';') : null
}

function breakers(raw: Record<string, unknown>): string | null {
  const value = raw.dry_sequence_breakers
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? (() => {
          try {
            const parsed: unknown = JSON.parse(value)
            return Array.isArray(parsed) ? parsed : []
          } catch {
            return value.split(',')
          }
        })()
      : []
  const clean = list.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean)
  return clean.length ? clean.join(' ') : null
}

function logitBias(raw: Record<string, unknown>): string | null {
  const value = raw.logit_bias
  if (!Array.isArray(value)) return null
  const parts: string[] = []
  for (const entry of value) {
    if (Array.isArray(entry) && entry.length >= 2) {
      const bias = num(entry[1])
      if (bias !== null) parts.push(`${String(entry[0])}${bias < 0 ? '' : '+'}${bias}`)
      continue
    }
    if (entry && typeof entry === 'object') {
      const e = entry as Record<string, unknown>
      const bias = num(e.value ?? e.bias)
      const id = e.id ?? e.token ?? e.text
      if (bias !== null && id !== undefined) parts.push(`${String(id)}${bias < 0 ? '' : '+'}${bias}`)
    }
  }
  return parts.length ? parts.join(' ') : null
}

function readSampling(raw: Record<string, unknown>, name: string, source: string): StSection {
  const mappings: StMapping[] = []
  const config: ModelConfig = {}
  const sampling: SamplingOverrides = {}
  const seen = new Set<string>()

  for (const rule of SAMPLERS) {
    if (!(rule.st in raw) || seen.has(rule.to ?? rule.st)) continue
    const value = num(raw[rule.st])
    if (value === null) continue
    if (!rule.to) {
      mappings.push({ from: rule.st, to: null, value: stReadableText(value), skipped: rule.skipped })
      continue
    }
    seen.add(rule.to)
    const mapped = rule.map ? round(rule.map(value)) : value
    config[rule.to] = mapped as ParamValue
    if (rule.side === 'both' && (rule.to === 'temperature' || rule.to === 'topP' || rule.to === 'topK' || rule.to === 'minP' || rule.to === 'repeatPenalty' || rule.to === 'maxTokens')) {
      sampling[rule.to] = mapped
    }
    mappings.push({ from: rule.st, to: rule.to, value: stReadableText(mapped) })
  }

  // ST keeps dynamic temperature as a range around the plain temperature; llama.cpp wants the spread.
  if (on(raw.dynatemp)) {
    const min = num(raw.min_temp)
    const max = num(raw.max_temp)
    if (min !== null && max !== null && max > min) {
      const mid = round((min + max) / 2)
      const range = round((max - min) / 2)
      config.temperature = mid
      config.dynatempRange = range
      sampling.temperature = mid
      mappings.push({ from: 'min_temp / max_temp', to: 'temperature + dynatempRange', value: `${mid} ±${range}` })
    }
  }

  const order = samplerOrder(raw)
  if (order) {
    config.samplers = order
    mappings.push({ from: 'samplers', to: 'samplers', value: order })
  }
  const dryBreakers = breakers(raw)
  if (dryBreakers) {
    config.dryBreakers = dryBreakers
    mappings.push({ from: 'dry_sequence_breakers', to: 'dryBreakers', value: dryBreakers })
  }
  const bias = logitBias(raw)
  if (bias) {
    config.logitBias = bias
    mappings.push({ from: 'logit_bias', to: 'logitBias', value: bias })
  }
  for (const key of ['banned_tokens', 'banned_strings'] as const) {
    const value = raw[key]
    if (typeof value === 'string' ? value.trim() : Array.isArray(value) && value.length) {
      mappings.push({
        from: key,
        to: null,
        value: Array.isArray(value) ? value.join(' ') : str(value),
        skipped: 'Seven has no banned-token list yet.'
      })
    }
  }

  return { kind: 'sampling', name, source, mappings, config, sampling, template: null, knowledge: [], prompts: [], folder: '', raw }
}

/** ST's built-in prompts that are slots it fills itself. Seven binds each of these natively. */
const ST_SLOTS = new Set(['chatHistory', 'worldInfoBefore', 'worldInfoAfter', 'charDescription', 'charPersonality', 'scenario', 'personaDescription', 'dialogueExamples'])

/**
 * Cleans one ST text and adds it as a prompt, or notes why it was left out. A prompt the preset had
 * switched off is kept only when real text is left, and its link stays out of the agent.
 */
function addPrompt(
  out: { prompts: StPrompt[]; mappings: StMapping[] },
  input: { id: string; label: string; raw: unknown; enabled: boolean; from?: string }
): void {
  const from = input.from ?? `prompt "${input.label}"`
  const { text, dropped } = cleanStText(input.raw)
  if (!text) {
    if (dropped !== 'Empty.') out.mappings.push({ from, to: null, value: `${String(input.raw ?? '').trim().length} chars`, skipped: dropped })
    return
  }
  out.prompts.push({ id: input.id, name: input.label, text, use: 'page', link: input.enabled, folder: '' })
  out.mappings.push({
    from,
    to: `page "${input.label}"`,
    value: `${text.length} chars${input.enabled ? '' : ', switched off in the preset'}`
  })
}

/**
 * The prompt order ST itself uses. A preset keeps one order per character; 100001 is the global one
 * ST's prompt manager edits, 100000 the older global slot. A prompt in no order is not in use.
 */
function globalOrder(raw: Record<string, unknown>): Record<string, unknown>[] | null {
  const orders = (Array.isArray(raw.prompt_order) ? raw.prompt_order : []).filter(
    (o): o is Record<string, unknown> => Boolean(o) && typeof o === 'object' && Array.isArray((o as Record<string, unknown>).order)
  )
  if (!orders.length) return null
  const pick =
    orders.find((o) => String(o.character_id) === '100001') ??
    orders.find((o) => String(o.character_id) === '100000') ??
    [...orders].sort((a, b) => (b.order as unknown[]).length - (a.order as unknown[]).length)[0]
  return (pick.order as unknown[]).filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
}

/** ST's prompt manager: every prompt it holds that has real text, in the order ST uses them. */
function promptManager(raw: Record<string, unknown>): { prompts: StPrompt[]; mappings: StMapping[] } {
  const out = { prompts: [] as StPrompt[], mappings: [] as StMapping[] }
  const byId = new Map<string, Record<string, unknown>>()
  for (const p of Array.isArray(raw.prompts) ? raw.prompts : []) {
    if (p && typeof p === 'object') {
      const entry = p as Record<string, unknown>
      const id = str(entry.identifier) || str(entry.name)
      if (id) byId.set(id, entry)
    }
  }
  const order = globalOrder(raw)
  const ids = new Set<string>()

  const take = (entry: Record<string, unknown>, enabled: boolean) => {
    const identifier = str(entry.identifier)
    const label = stTitle(str(entry.name), '') || stTitle(identifier, '') || `Prompt ${out.prompts.length + 1}`
    // Markers are ST's slots for chat history, persona, scenario and world info: Seven binds those
    // itself. The built-in slot ids are checked too, for presets that lost the marker flag.
    if (on(entry.marker) || ST_SLOTS.has(identifier)) {
      out.mappings.push({ from: `prompt "${label}"`, to: null, value: 'slot', skipped: 'A slot ST fills in itself; Seven binds it natively.' })
      return
    }
    let id = identifier || toId(label) || `prompt-${out.prompts.length + 1}`
    while (ids.has(id)) id = `${id}-2`
    ids.add(id)
    addPrompt(out, { id, label, raw: entry.content, enabled })
  }

  if (order) {
    for (const item of order) {
      const entry = byId.get(str(item.identifier))
      if (!entry) continue
      byId.delete(str(item.identifier))
      take(entry, item.enabled !== false)
    }
    // Not in ST's order, so ST never sends it: kept only for its text, switched off.
    for (const [, entry] of byId) take(entry, false)
  } else {
    for (const [, entry] of byId) take(entry, entry.enabled !== false)
  }

  for (const key of ['impersonation_prompt', 'new_chat_prompt', 'new_group_chat_prompt', 'continue_nudge_prompt', 'group_nudge_prompt', 'wi_format', 'scenario_format', 'personality_format'] as const) {
    const text = str(raw[key]).trim()
    if (text) out.mappings.push({ from: key, to: null, value: `${text.length} chars`, skipped: 'Seven writes these itself.' })
  }

  return out
}

function readChatCompletion(raw: Record<string, unknown>, name: string, source: string): StSection {
  const base = readSampling(raw, name, source)
  const { prompts, mappings } = promptManager(raw)
  return {
    ...base,
    kind: 'chat_completion',
    mappings: [...base.mappings, ...mappings],
    prompts: withFolder(prompts, name),
    folder: prompts.length ? stFolder(name) : ''
  }
}

/** The folder a preset's pages are made in. */
export function stFolder(name: string): string {
  return `SillyTavern/${name}`
}

function withFolder(prompts: StPrompt[], name: string): StPrompt[] {
  return prompts.map((p) => ({ ...p, folder: stFolder(name) }))
}

/** ST's instruct sequences, written out as a chat template Seven can hand to llama-server. */
function instructTemplate(raw: Record<string, unknown>): string {
  const sys = str(raw.system_sequence)
  const sysOut = str(raw.system_sequence_suffix) || str(raw.stop_sequence)
  const userIn = str(raw.input_sequence)
  const userOut = str(raw.input_suffix)
  const botIn = str(raw.output_sequence)
  const botOut = str(raw.output_suffix)
  const first = str(raw.first_output_sequence) || botIn
  const jsonStr = (value: string) => JSON.stringify(value)

  return [
    '{%- for message in messages -%}',
    '{%- if message.role == "system" -%}',
    `{{ ${jsonStr(sys)} }}{{ message.content }}{{ ${jsonStr(sysOut)} }}`,
    '{%- elif message.role == "user" -%}',
    `{{ ${jsonStr(userIn)} }}{{ message.content }}{{ ${jsonStr(userOut)} }}`,
    '{%- else -%}',
    `{{ ${jsonStr(botIn)} }}{{ message.content }}{{ ${jsonStr(botOut)} }}`,
    '{%- endif -%}',
    '{%- endfor -%}',
    '{%- if add_generation_prompt -%}',
    `{{ ${jsonStr(first)} }}`,
    '{%- endif -%}'
  ].join('\n')
}

function readInstruct(raw: Record<string, unknown>, name: string, source: string): StSection {
  const mappings: StMapping[] = []
  const pairs: [string, string][] = [
    ['system_sequence', 'template: before a system message'],
    ['system_sequence_suffix', 'template: after a system message'],
    ['input_sequence', 'template: before what you say'],
    ['input_suffix', 'template: after what you say'],
    ['output_sequence', 'template: before the reply'],
    ['output_suffix', 'template: after the reply'],
    ['first_output_sequence', 'template: the reply prompt'],
    ['stop_sequence', 'template: stop sequence']
  ]
  for (const [key, to] of pairs) {
    const value = str(raw[key])
    if (value) mappings.push({ from: key, to, value: stShown(value) })
  }
  for (const key of ['activation_regex', 'names_behavior', 'names_as_stop_strings', 'macro', 'wrap', 'skip_examples'] as const) {
    if (key in raw) {
      mappings.push({ from: key, to: null, value: stReadableText(raw[key]), skipped: 'Seven decides this itself.' })
    }
  }
  const out = { prompts: [] as StPrompt[], mappings }
  addPrompt(out, { id: 'system-prompt', label: 'System Prompt', raw: raw.system_prompt, enabled: true, from: 'system_prompt' })

  return {
    kind: 'instruct',
    name,
    source,
    mappings,
    config: {},
    sampling: {},
    template: instructTemplate(raw),
    knowledge: [],
    prompts: withFolder(out.prompts, name),
    folder: out.prompts.length ? stFolder(name) : '',
    raw
  }
}

function readContext(raw: Record<string, unknown>, name: string, source: string): StSection {
  const mappings: StMapping[] = []
  const story = str(raw.story_string).trim()
  if (story) {
    mappings.push({
      from: 'story_string',
      to: null,
      value: `${story.length} chars`,
      skipped: 'Seven builds the prompt itself; keep anything you want from it in the system prompt.'
    })
  }
  for (const key of ['chat_start', 'example_separator'] as const) {
    const value = str(raw[key])
    if (value) mappings.push({ from: key, to: null, value: stShown(value), skipped: 'Seven separates turns itself.' })
  }
  const out = { prompts: [] as StPrompt[], mappings }
  addPrompt(out, { id: 'system-prompt', label: 'System Prompt', raw: raw.system_prompt, enabled: true, from: 'system_prompt' })
  const trim = num(raw.context_size ?? raw.max_context)
  if (trim !== null) mappings.push({ from: 'context_size', to: 'contextSize', value: String(trim) })

  return {
    kind: 'context',
    name,
    source,
    mappings,
    config: trim === null ? {} : { contextSize: trim },
    sampling: {},
    template: null,
    knowledge: [],
    prompts: withFolder(out.prompts, name),
    folder: out.prompts.length ? stFolder(name) : '',
    raw
  }
}

function readSysprompt(raw: Record<string, unknown>, name: string, source: string): StSection {
  const out = { prompts: [] as StPrompt[], mappings: [] as StMapping[] }
  addPrompt(out, { id: 'system-prompt', label: name, raw: raw.content, enabled: true, from: 'content' })
  addPrompt(out, { id: 'post-history', label: `${name} (after the chat)`, raw: raw.post_history, enabled: true, from: 'post_history' })
  return {
    kind: 'sysprompt',
    name,
    source,
    mappings: out.mappings,
    config: {},
    sampling: {},
    template: null,
    knowledge: [],
    prompts: withFolder(out.prompts, name),
    folder: out.prompts.length ? stFolder(name) : '',
    raw
  }
}

function readReasoning(raw: Record<string, unknown>, name: string, source: string): StSection {
  const mappings: StMapping[] = []
  for (const key of ['prefix', 'suffix', 'separator'] as const) {
    const value = str(raw[key])
    if (value) {
      mappings.push({
        from: key,
        to: null,
        value: stShown(value),
        skipped: "The model's own template marks its thinking in Seven."
      })
    }
  }
  return { kind: 'reasoning', name, source, mappings, config: {}, sampling: {}, template: null, knowledge: [], prompts: [], folder: '', raw }
}


/** ST writes a lorebook's entries as an object keyed by position, or as a plain list. */
function lorebookEntries(raw: Record<string, unknown>): Record<string, unknown>[] {
  const value = raw.entries
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : []
  return list.filter((e): e is Record<string, unknown> => Boolean(e) && typeof e === 'object' && !Array.isArray(e))
}

const keyList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [])
    .filter((k): k is string => typeof k === 'string')
    .map((k) => k.trim())
    .filter(Boolean)

/** A lorebook becomes a world's knowledge: its keys become tags, a constant entry becomes a pinned one. */
function readLorebook(raw: Record<string, unknown>, name: string, source: string): StSection {
  const mappings: StMapping[] = []
  const knowledge: WorldKnowledge[] = []
  const noted = new Set<string>()

  for (const entry of lorebookEntries(raw)) {
    const keys = [...keyList(entry.key ?? entry.keys), ...keyList(entry.keysecondary ?? entry.secondary_keys)]
    const title = stTitle(str(entry.comment), '') || stTitle(str(entry.name), '') || stTitle(keys[0] ?? '', '')
    const { text, dropped } = cleanStText(entry.content)
    const label = title || `Entry ${knowledge.length + 1}`
    if (!text) {
      if (title && dropped !== 'Empty.') mappings.push({ from: `entry "${label}"`, to: null, value: 'no text', skipped: dropped })
      continue
    }
    if (on(entry.disable) || entry.enabled === false) {
      mappings.push({ from: `entry "${label}"`, to: null, value: `${text.length} chars`, skipped: 'Switched off in the lorebook.' })
      continue
    }
    const made = cleanKnowledge({
      id: toId(str(entry.uid) || title || keys[0] || `entry-${knowledge.length + 1}`),
      name: label,
      text,
      tags: keys.map((k) => k.toLowerCase()),
      ...(on(entry.constant) ? { pinned: true } : {}),
      scope: 'global'
    })
    if (!made) continue
    knowledge.push(made)
    mappings.push({
      from: `entry "${label}"`,
      to: `knowledge "${made.name}"`,
      value: [`${text.length} chars`, keys.length ? `${keys.length} key${keys.length === 1 ? '' : 's'}` : '', made.pinned ? 'always on' : '']
        .filter(Boolean)
        .join(', ')
    })
    for (const key of ['order', 'insertion_order', 'position', 'depth', 'probability', 'selectiveLogic', 'scanDepth', 'caseSensitive', 'matchWholeWords', 'group', 'excludeRecursion', 'preventRecursion', 'useProbability', 'role', 'sticky', 'cooldown', 'delay', 'automationId'] as const) {
      if (!(key in entry) || noted.has(key)) continue
      noted.add(key)
      mappings.push({ from: key, to: null, value: stReadableText(entry[key]), skipped: 'Seven decides when knowledge is in reach itself.' })
    }
  }

  return { kind: 'lorebook', name, source, mappings, config: {}, sampling: {}, template: null, knowledge, prompts: [], folder: '', raw }
}

const READERS: Record<StSectionKind, (raw: Record<string, unknown>, name: string, source: string) => StSection> = {
  sampling: readSampling,
  chat_completion: readChatCompletion,
  context: readContext,
  instruct: readInstruct,
  sysprompt: readSysprompt,
  reasoning: readReasoning,
  lorebook: readLorebook
}

export const ST_SECTION_LABEL: Record<StSectionKind, string> = {
  sampling: 'Samplers',
  chat_completion: 'Chat completion preset',
  context: 'Context template',
  instruct: 'Instruct template',
  sysprompt: 'System prompt',
  reasoning: 'Reasoning template',
  lorebook: 'Lorebook'
}

export const ST_SECTION_NOTE: Record<StSectionKind, string> = {
  sampling: 'Temperature, penalties, DRY, XTC and the rest. Goes to a model, and the six an agent keeps itself.',
  chat_completion: "Samplers plus every prompt with real text, cleaned of ST's tags and macros. Each becomes its own page, in ST's own order; slots ST fills itself are left to Seven.",
  context: 'How ST assembled its prompt. Seven builds its own, so only the system prompt (as a page) and context size come over.',
  instruct: 'The sequences around each turn, written out as a chat template for a model with none of its own.',
  sysprompt: 'A system prompt, kept as a page an agent links to.',
  reasoning: 'How ST marked thinking. Seven reads that from the model, so this is here to look at only.',
  lorebook: "World info entries, each one a piece of a world's knowledge. Their keys become its tags, and an always-on entry is pinned."
}

/** What a loose JSON object looks like, so a file with no name still lands in the right place. */
function detect(raw: Record<string, unknown>): StSectionKind | null {
  if ('entries' in raw && raw.entries && typeof raw.entries === 'object') return 'lorebook'
  if ('story_string' in raw) return 'context'
  if ('input_sequence' in raw || 'output_sequence' in raw) return 'instruct'
  if ('prompts' in raw && ('prompt_order' in raw || 'chat_completion_source' in raw)) return 'chat_completion'
  if ('content' in raw && ('post_history' in raw || 'name' in raw)) return 'sysprompt'
  if ('prefix' in raw && 'suffix' in raw && 'separator' in raw) return 'reasoning'
  if (SAMPLERS.some((r) => r.st in raw) || 'samplers' in raw || 'sampler_priority' in raw) return 'sampling'
  return null
}

/** The keys a master export keeps each kind under. */
const MASTER_KEYS: [string, StSectionKind][] = [
  ['preset', 'sampling'],
  ['textCompletionPreset', 'sampling'],
  ['openai_settings', 'chat_completion'],
  ['chatCompletionPreset', 'chat_completion'],
  ['context', 'context'],
  ['instruct', 'instruct'],
  ['sysprompt', 'sysprompt'],
  ['system_prompt', 'sysprompt'],
  ['reasoning', 'reasoning'],
  ['worldInfo', 'lorebook'],
  ['world_info', 'lorebook'],
  ['character_book', 'lorebook'],
  ['lorebook', 'lorebook']
]

function nameOf(raw: Record<string, unknown>, fallback: string): string {
  return stTitle(str(raw.name), '') || stTitle(str(raw.preset_name), '') || stTitle(fallback, fallback)
}

/** Reads one dropped file: a single preset, or a master export holding several. */
export function readStFile(source: string, text: string): StFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { source, sections: [], error: 'That file is not JSON.' }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { source, sections: [], error: 'A SillyTavern preset is a JSON object.' }
  }
  const raw = parsed as Record<string, unknown>
  if ('items' in raw || 'about' in raw || 'seven' in raw) {
    return { source, sections: [], error: "That is one of Seven's own files, not a SillyTavern preset." }
  }
  const stem = source.replace(/\.[^.]+$/, '').split(/[\\/]/).pop() || source
  const sections: StSection[] = []

  for (const [key, kind] of MASTER_KEYS) {
    const part = raw[key]
    if (part && typeof part === 'object' && !Array.isArray(part)) {
      const inner = part as Record<string, unknown>
      sections.push(READERS[kind](inner, nameOf(inner, `${stem} · ${ST_SECTION_LABEL[kind]}`), source))
    }
  }
  if (sections.length) return { source, sections }

  const kind = detect(raw)
  if (!kind) return { source, sections: [], error: 'Nothing in that file looks like a SillyTavern preset.' }
  return { source, sections: [READERS[kind](raw, nameOf(raw, stem), source)] }
}

/** What a section will actually change, in one line, for the card that offers it. */
export function stSectionSummary(section: StSection): string {
  const bits: string[] = []
  const settings = Object.keys(section.config).length
  if (settings) bits.push(`${settings} model setting${settings === 1 ? '' : 's'}`)
  const own = Object.keys(section.sampling).length
  if (own) bits.push(`${own} agent sampler${own === 1 ? '' : 's'}`)
  if (section.template) bits.push('a chat template')
  if (section.knowledge.length) bits.push(`${section.knowledge.length} lorebook entr${section.knowledge.length === 1 ? 'y' : 'ies'}`)
  const pages = section.prompts.filter((p) => p.use === 'page').length
  if (pages) bits.push(`${pages} page${pages === 1 ? '' : 's'}`)
  const skipped = section.mappings.filter((m) => m.skipped).length
  if (skipped) bits.push(`${skipped} left behind`)
  return bits.length ? bits.join(' · ') : 'nothing Seven can use'
}
