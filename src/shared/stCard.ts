import { toId } from './ids'
import { cleanStText, stLabel, stReadableText } from './stText'
import { stTitle, type StMapping } from './sillytavern'

/**
 * Reading SillyTavern character cards: V1, V2 (`chara_card_v2`) and V3 (`chara_card_v3`) JSON, and the
 * PNG cards that carry the same JSON in a `chara` or `ccv3` text chunk. A card is a character, so it
 * becomes a character sheet, never a page. Every text on it is cleaned of ST's tags and macros:
 * `{{char}}` becomes the card's own name, and `{{user}}` stays as Seven's own name token, which Seven
 * fills in with whoever the user is playing when the sheet is handed to an agent.
 */
export interface StCardEntry {
  name: string
  text: string
  keys: string[]
  /** Always in reach, not only when a key comes up. */
  constant: boolean
}

export interface StCard {
  name: string
  /** ST's description: who they are and what they look like. */
  description: string
  personality: string
  scenario: string
  /** The first message, then any alternates, in order. */
  greetings: string[]
  /** Example dialogue: how they talk. */
  examples: string
  /** The card's own system prompt and post-history instructions, kept as the author's notes. */
  authorNotes: string
  tags: string[]
  creator: string
  /** The card author's notes for whoever reads the card. */
  creatorNotes: string
  /**
   * Everything else the card carries (its version, source, ST's extension settings such as linked
   * lorebooks, talkativeness, regex scripts, Chub's metadata, and any field Seven has no named home for),
   * written out as readable text so nothing on the card is lost.
   */
  extras: string
  /**
   * Picture links the card names (its avatar, its V3 icon assets, or one worked out from its Chub
   * path). Only offered: nothing is fetched unless the user picks one, and the fetch checks it.
   */
  imageLinks: StCardImageLink[]
  /**
   * Card text that was really JSON (an object of named sections, or a list of them), split into one
   * part per section, each going to its own sheet box. The user names the boxes before importing.
   */
  parts: StCardPart[]
  /** The card's lorebook. */
  book: StCardEntry[]
  mappings: StMapping[]
  /** Box names the user gave the card's own texts in the importer; any not named go to their usual box (`ST_CARD_TEXTS`). */
  boxes?: Partial<Record<StCardText, string>>
  /** The card's own texts the user left out of the import. */
  textsOff?: StCardText[]
}

export interface StCardPart {
  /** The card field the text was in, such as `description`. */
  from: string
  /** The section's name inside that field's JSON. */
  key: string
  text: string
  /** The sheet box it goes into. Parts given the same box share it; an empty name leaves the part out. */
  field: string
  /** Left out of the import by the user, whatever its box is called. */
  off?: boolean
}

/** The card's own texts that land on the sheet, each with the box it goes into unless the user picks another. */
export const ST_CARD_TEXTS = {
  description: { label: 'Description', box: 'Identity' },
  personality: { label: 'Personality', box: 'Personality' },
  // Goes to the story's backstory, not a sheet box, so it can only be kept or left out.
  scenario: { label: 'Scenario', box: 'Story · Backstory' },
  examples: { label: 'Example dialogue', box: 'Speech' },
  greetings: { label: 'Greetings', box: 'Greetings' },
  authorNotes: { label: 'Card instructions', box: "Author's notes" },
  creatorNotes: { label: "Creator's notes", box: "Creator's notes" },
  extras: { label: 'Everything else on the card', box: 'Card extras' }
} as const

export type StCardText = keyof typeof ST_CARD_TEXTS

/** A card text as it goes onto the sheet. */
export function stCardText(card: StCard, key: StCardText): string {
  return key === 'greetings' ? card.greetings.join('\n\n---\n\n') : card[key]
}

/** The box a card text goes into, whether or not it is imported. */
export function stCardBoxName(card: StCard, key: StCardText): string {
  return card.boxes?.[key]?.trim() || ST_CARD_TEXTS[key].box
}

/** The box a card text goes into, or null when the user left it out. */
export function stCardBox(card: StCard, key: StCardText): string | null {
  return card.textsOff?.includes(key) ? null : stCardBoxName(card, key)
}

/** The mapping line a part shows in the Fields tab, so renaming a part's box can update it. */
export const stPartFrom = (part: Pick<StCardPart, 'from' | 'key'>): string => `${part.from} → ${part.key}`

/**
 * Card text that is really JSON: an object of named sections, or a list of such objects (a key that
 * comes up twice keeps both values). Tolerates trailing commas, which hand-written cards often have.
 * Null when the text is ordinary prose.
 */
function jsonSections(raw: unknown): [string, unknown][] | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text.startsWith('{') && !text.startsWith('[')) return null
  const attempt = (s: string): unknown => {
    try {
      return JSON.parse(s)
    } catch {
      return undefined
    }
  }
  const value = attempt(text) ?? attempt(text.replace(/,\s*([}\]])/g, '$1'))
  const objects = Array.isArray(value) ? value.map(obj) : [obj(value)]
  if (!objects.length || objects.some((o) => !o)) return null
  const out: [string, unknown][] = []
  for (const o of objects as Record<string, unknown>[]) {
    for (const [key, v] of Object.entries(o)) {
      const at = out.findIndex(([k]) => k === key)
      if (at < 0) out.push([key, v])
      else out[at] = [key, [out[at][1], v]]
    }
  }
  return out.length ? out : null
}

export interface StCardImageLink {
  url: string
  /** Where on the card it came from. */
  from: string
  /** True when the card states this address; false when Seven worked it out from something else. */
  stated: boolean
}

/** A web address from the card, kept only when it really is one (http or https). */
function webAddress(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function imageLinksOf(data: Record<string, unknown>, chub: Record<string, unknown> | null): StCardImageLink[] {
  const out: StCardImageLink[] = []
  const add = (value: unknown, from: string, stated: boolean) => {
    const url = webAddress(value)
    if (url && !out.some((l) => l.url === url)) out.push({ url, from, stated })
  }
  add(data.avatar, 'avatar', true)
  for (const asset of Array.isArray(data.assets) ? data.assets : []) {
    const a = obj(asset)
    if (a && (a.type === 'icon' || a.type === 'avatar')) add(a.uri, `assets · ${str(a.name) || str(a.type)}`, true)
  }
  if (chub) {
    add(chub.avatar_url ?? chub.avatar, 'extensions.chub', true)
    const path = str(chub.full_path).trim()
    if (path && /^[\w.\-]+\/[\w.\-]+$/.test(path)) add(`https://avatars.charhub.io/avatars/${path}/avatar.webp`, 'worked out from extensions.chub.full_path', false)
  }
  return out
}

export interface StCardFile {
  source: string
  card: StCard | null
  error?: string
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

/** True when a parsed JSON object is a character card rather than a preset. */
export function isStCard(raw: Record<string, unknown>): boolean {
  if (raw.spec === 'chara_card_v2' || raw.spec === 'chara_card_v3') return true
  return typeof raw.name === 'string' && ('first_mes' in raw || 'mes_example' in raw) && ('description' in raw || 'personality' in raw)
}

function bookOf(raw: unknown, mappings: StMapping[], names: { char: string }): StCardEntry[] {
  const book = obj(raw)
  const entries = book ? (Array.isArray(book.entries) ? book.entries : obj(book.entries) ? Object.values(book.entries as object) : []) : []
  const out: StCardEntry[] = []
  for (const value of entries) {
    const e = obj(value)
    if (!e) continue
    const keys = [...(Array.isArray(e.keys) ? e.keys : Array.isArray(e.key) ? e.key : [])].filter((k): k is string => typeof k === 'string' && Boolean(k.trim())).map((k) => k.trim())
    const label = stTitle(str(e.comment) || str(e.name), '') || stTitle(keys[0] ?? '', '') || `Entry ${out.length + 1}`
    if (e.enabled === false || e.disable === true) {
      mappings.push({ from: `lorebook "${label}"`, to: null, value: 'off', skipped: 'Switched off in the card.' })
      continue
    }
    const { text, dropped } = cleanStText(e.content, names)
    if (!text) {
      if (dropped !== 'Empty.') mappings.push({ from: `lorebook "${label}"`, to: null, value: 'no text', skipped: dropped })
      continue
    }
    out.push({ name: label, text, keys, constant: e.constant === true })
    mappings.push({ from: `lorebook "${label}"`, to: 'knowledge', value: `${text.length} chars` })
  }
  return out
}

/** Reads a card from its parsed JSON. */
export function readStCard(raw: Record<string, unknown>): StCard {
  const data = (raw.spec === 'chara_card_v2' || raw.spec === 'chara_card_v3') && obj(raw.data) ? (obj(raw.data) as Record<string, unknown>) : raw
  const name = str(data.name).trim() || str(raw.name).trim() || 'Imported character'
  const names = { char: name }
  const mappings: StMapping[] = []
  const clean = (key: string, to: string, value: unknown = data[key]): string => {
    const { text, dropped } = cleanStText(value, names)
    if (text) mappings.push({ from: key, to, value: `${text.length} chars`, preview: text.slice(0, 400) })
    else if (dropped && dropped !== 'Empty.') mappings.push({ from: key, to: null, value: 'no text', skipped: dropped })
    return text
  }

  // Text that is really JSON is split, one sheet box per section, named after the section. The user
  // renames, merges or drops boxes in the importer; ordinary prose goes to its usual place.
  const parts: StCardPart[] = []
  const splitOrClean = (key: string, to: string): string => {
    const sections = jsonSections(data[key])
    if (!sections) return clean(key, to)
    for (const [section, value] of sections) {
      const text = cleanStText(stReadableText(value), names).text
      if (!text) continue
      const part = { from: key, key: section, text, field: section.trim() }
      parts.push(part)
      mappings.push({ from: stPartFrom(part), to: `Sheet · ${part.field}`, value: `${text.length} chars`, preview: text.slice(0, 400) })
    }
    return ''
  }
  const description = splitOrClean('description', 'Sheet · Identity')
  const personality = splitOrClean('personality', 'Sheet · Personality')
  const scenario = splitOrClean('scenario', 'Story · Backstory')
  const first = clean('first_mes', 'Sheet · Greetings')
  const alternates = (Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [])
    .map((g) => cleanStText(g, names).text)
    .filter(Boolean)
  if (alternates.length) mappings.push({ from: 'alternate_greetings', to: 'Sheet · Greetings', value: `${alternates.length}` })
  const examples = clean('mes_example', 'Sheet · Speech')
  const notes = [clean('system_prompt', "Sheet · Author's notes"), clean('post_history_instructions', "Sheet · Author's notes")].filter(Boolean)
  const tags = (Array.isArray(data.tags) ? data.tags : []).filter((t): t is string => typeof t === 'string' && Boolean(t.trim())).map((t) => t.trim())
  const creatorNotes = clean('creator_notes', "Sheet · Creator's notes")

  // ST's per-character depth prompt is an instruction for the character, so it joins the author's notes.
  const extensions = obj(data.extensions) ?? {}
  const depth = obj(extensions.depth_prompt)
  const depthText = depth ? cleanStText(depth.prompt, names).text : ''
  if (depthText) {
    const at = typeof depth?.depth === 'number' ? ` (ST inserted it ${depth.depth} messages from the end${typeof depth?.role === 'string' ? `, as ${depth.role}` : ''})` : ''
    notes.push(`Depth prompt${at}:\n${depthText}`)
    mappings.push({ from: 'extensions.depth_prompt', to: "Sheet · Author's notes", value: `${depthText.length} chars`, preview: depthText.slice(0, 400) })
  }

  // Every other field on the card comes across too, as readable text on the sheet.
  const used = new Set(['name', 'description', 'personality', 'scenario', 'first_mes', 'alternate_greetings', 'group_only_greetings', 'mes_example', 'system_prompt', 'post_history_instructions', 'tags', 'creator_notes', 'creator', 'extensions', 'character_book', 'avatar'])
  const groupOnly = (Array.isArray(data.group_only_greetings) ? data.group_only_greetings : []).map((g) => cleanStText(g, names).text).filter(Boolean)
  if (groupOnly.length) mappings.push({ from: 'group_only_greetings', to: 'Sheet · Greetings', value: `${groupOnly.length}` })
  const extraParts: string[] = []
  const addExtra = (from: string, label: string, value: unknown) => {
    const text = stReadableText(value)
    if (!text) return
    extraParts.push(text.includes('\n') ? `${label}:\n${text}` : `${label}: ${text}`)
    mappings.push({ from, to: 'Sheet · Card extras', value: text.length > 60 ? `${text.length} chars` : text, preview: text.slice(0, 400) })
  }
  const creator = str(data.creator).trim()
  if (creator) addExtra('creator', 'Creator', creator)
  const avatar = str(data.avatar).trim()
  if (avatar && avatar !== 'none') addExtra('avatar', 'Avatar', avatar)
  for (const [key, value] of Object.entries(data)) if (!used.has(key)) addExtra(key, stLabel(key), value)
  const chub = obj(extensions.chub)
  if (chub && typeof chub.full_path === 'string' && chub.full_path.trim()) addExtra('extensions.chub.full_path', 'Source', `https://chub.ai/characters/${chub.full_path.trim()}`)
  for (const [key, value] of Object.entries(extensions)) {
    if (key === 'depth_prompt') continue
    addExtra(`extensions.${key}`, key === 'chub' ? 'Chub' : stLabel(key), value)
  }

  return {
    name,
    description,
    personality,
    scenario,
    greetings: [first, ...alternates, ...groupOnly.map((g) => `(Group chats only)\n${g}`)].filter(Boolean),
    examples,
    authorNotes: notes.join('\n\n'),
    tags,
    creator,
    creatorNotes,
    extras: extraParts.join('\n\n'),
    imageLinks: imageLinksOf(data, chub),
    parts,
    book: bookOf(data.character_book, mappings, names),
    mappings
  }
}

function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder('utf-8').decode(bytes)
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

/** The card JSON a PNG carries in its `ccv3` or `chara` text chunk, or null when it carries none. */
export function pngCardText(bytes: Uint8Array): string | null {
  if (bytes.length < 8 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const latin = new TextDecoder('latin1')
  const found: Record<string, string> = {}
  let at = 8
  while (at + 8 <= bytes.length) {
    const length = view.getUint32(at)
    const type = latin.decode(bytes.subarray(at + 4, at + 8))
    const start = at + 8
    if (start + length > bytes.length) break
    if (type === 'tEXt') {
      const chunk = bytes.subarray(start, start + length)
      const zero = chunk.indexOf(0)
      if (zero > 0) {
        const keyword = latin.decode(chunk.subarray(0, zero)).toLowerCase()
        if (keyword === 'chara' || keyword === 'ccv3') found[keyword] = latin.decode(chunk.subarray(zero + 1))
      }
    }
    if (type === 'IEND') break
    at = start + length + 4
  }
  const text = found.ccv3 ?? found.chara
  if (!text) return null
  try {
    return decodeBase64Utf8(text)
  } catch {
    return null
  }
}

/** Reads a dropped card file: JSON text, or a PNG's bytes. */
export function readStCardFile(source: string, input: { text?: string; bytes?: Uint8Array }): StCardFile {
  const text = input.bytes ? pngCardText(input.bytes) : (input.text ?? null)
  if (!text) return { source, card: null, error: 'That picture carries no SillyTavern character card.' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { source, card: null, error: 'The card in that file is not JSON.' }
  }
  const raw = obj(parsed)
  if (!raw || !isStCard(raw)) return { source, card: null, error: 'That is not a SillyTavern character card.' }
  return { source, card: readStCard(raw) }
}

/** The id a card's lorebook entry gets in a world's knowledge. */
export function stCardEntryId(card: StCard, entry: StCardEntry): string {
  return toId(`${card.name}-${entry.name}`) || toId(entry.name) || 'entry'
}
