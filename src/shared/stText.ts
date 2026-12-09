import { CHAR_TOKEN, USER_TOKEN } from './imported'

/**
 * Cleaning a piece of SillyTavern text before Seven keeps it. ST presets are full of fragments that
 * only make sense inside ST's own prompt builder — a lone `<scenario>` that opens a block another entry
 * closes, macros ST fills in itself — so each text is cleaned on its own and dropped when nothing real
 * is left.
 */
export interface StCleaned {
  /** The clean text, or '' when it was dropped. */
  text: string
  /** Why it was dropped, when it was. */
  dropped?: string
}

export interface StNames {
  /** What `{{char}}` becomes. Left as Seven's own `{{char}}` when not given, which Seven fills in for the agent. */
  char?: string
  /** What `{{user}}` becomes. Left as Seven's own `{{user}}` when not given. */
  user?: string
}

const MACRO = /\{\{([\s\S]*?)\}\}/g
const TAG = /<\/?[A-Za-z_][\w:.-]*(?:\s[^<>]*)?\/?>/g
const OUTER = /^<([A-Za-z_][\w:.-]*)(?:\s[^<>]*)?>([\s\S]*)<\/\1\s*>$/

/** ST's macro names, lower-cased and without their arguments. */
function macroName(body: string): { name: string; args: string[] } {
  const trimmed = body.trim()
  if (trimmed.startsWith('//')) return { name: '//', args: [] }
  const split = trimmed.includes('::') ? trimmed.split('::') : trimmed.split(/[:\s]/)
  const [head, ...args] = split
  return { name: head.trim().toLowerCase(), args: trimmed.includes('::') ? args : args.join(' ').split(',') }
}

/** One macro, as Seven keeps it: a name it binds itself, a plain stand-in, or nothing. */
function macro(body: string, names: StNames): string {
  const { name, args } = macroName(body)
  if (name === 'char' || name === 'charname' || name === 'bot') return names.char ?? CHAR_TOKEN
  if (name === 'user' || name === 'username') return names.user ?? USER_TOKEN
  if (name === 'newline') return '\n'
  if (name === 'random' || name === 'pick') {
    const options = args.map((a) => a.trim()).filter(Boolean)
    return options.length ? options.join(' / ') : ''
  }
  // Everything else is something ST fills in from its own state (the card's description, the time,
  // variables, the last message) or only steers ST's own builder. Seven binds those natively.
  return ''
}

/** Turns ST's macros into Seven's: `{{char}}` and `{{user}}` stay as names Seven fills in, the rest go. */
export function translateStMacros(raw: string, names: StNames = {}): string {
  const legacy = raw.replace(/<BOT>/g, '{{char}}').replace(/<USER>/g, '{{user}}').replace(/^\s*<START>\s*$/gm, '')
  if (!legacy.includes('{{')) return legacy
  return legacy
    .split('\n')
    .flatMap((line) => {
      if (!line.includes('{{')) return [line]
      let removed = false
      let trailing = false
      const out = line.replace(MACRO, (whole, body: string, at: number) => {
        const value = macro(body, names)
        if (!value) {
          removed = true
          if (!line.slice(at + whole.length).trim()) trailing = true
        }
        return value
      })
      // A line that held only a macro, or a short lead-in whose value was a macro ST filled in
      // ("Description: {{description}}", "Time is {{time}}"), says nothing now.
      if (removed && (!out.trim() || (trailing && out.trim().length <= 60))) return []
      return [removed ? out.replace(/[ \t]{2,}/g, ' ').replace(/\s+$/, '') : out]
    })
    .join('\n')
}

/** Strips a matching tag pair around the whole text, so `<rules>…</rules>` keeps just what is inside. */
export function stripOuterTag(text: string): string {
  let current = text.trim()
  for (;;) {
    const m = OUTER.exec(current)
    if (!m) return current
    const [, name, inner] = m
    // `<a>x</a><a>y</a>` is two blocks, not one wrapped one.
    if (new RegExp(`</?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s>/]`, 'i').test(inner)) return current
    current = inner.trim()
  }
}

/** True when nothing but tags is there: a block ST opens in one entry and closes in another. */
export function isOnlyTags(text: string): boolean {
  const stripped = text.replace(TAG, '')
  return stripped.length !== text.length && stripped.trim() === ''
}

let htmlAsMarkdown: ((text: string) => string) | null = null

/**
 * Gives the ST readers a way to turn HTML (and its CSS) in card and preset text into Markdown. It needs
 * a DOM, so the window that reads dropped files hands in Seven's editor converter; without one the
 * text is kept as it is.
 */
export function setStHtmlToMarkdown(convert: (text: string) => string): void {
  htmlAsMarkdown = convert
}

export function cleanStText(raw: unknown, names: StNames = {}): StCleaned {
  const start = typeof raw === 'string' ? raw.trim() : ''
  if (!start) return { text: '', dropped: 'Empty.' }
  if (isOnlyTags(start)) return { text: '', dropped: 'Only a tag: ST opens or closes a block with it.' }
  const macrosDone = translateStMacros(start, names).trim()
  const translated = (htmlAsMarkdown ? htmlAsMarkdown(macrosDone) : macrosDone).trim()
  if (!translated) return { text: '', dropped: 'Only ST macros, which Seven fills in itself.' }
  if (isOnlyTags(translated)) return { text: '', dropped: 'Only a tag: ST opens or closes a block with it.' }
  const text = stripOuterTag(translated).replace(/\n{3,}/g, '\n\n').trim()
  if (!text) return { text: '', dropped: 'Only a tag: ST opens or closes a block with it.' }
  return { text }
}

/** A short ST value shown as text: line breaks and tabs made visible, never JSON quotes and escapes. */
export function stShown(value: string): string {
  return value.replace(/\r?\n/g, '↵').replace(/\t/g, '⇥')
}

/** `depth_prompt` → `Depth prompt`. */
export function stLabel(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1).toLowerCase() : key
}

const isBlank = (v: unknown): boolean =>
  v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.every(isBlank)) || (typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every(isBlank))

/**
 * Any ST value written out as plain readable text, for people and agents alike: strings as they are,
 * lists as one line or a bulleted list, objects as `Label: value` lines, nested ones indented. Empty
 * parts are left out. Never JSON.
 */
export function stReadable(value: unknown, indent = ''): string {
  if (isBlank(value)) return ''
  if (typeof value === 'string') return value.trim().replace(/\n/g, `\n${indent}`)
  if (typeof value !== 'object') return String(value)
  if (Array.isArray(value)) {
    const items = value.filter((v) => !isBlank(v))
    if (items.every((v) => typeof v !== 'object')) {
      const flat = items.map((v) => stReadable(v, indent))
      return flat.join(', ').length <= 120 && flat.every((t) => !t.includes('\n')) ? flat.join(', ') : flat.map((t) => `\n${indent}- ${t}`).join('')
    }
    return items.map((v) => `\n${indent}- ${stReadable(v, `${indent}  `).replace(/^\n\s*/, '')}`).join('')
  }
  return Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => !isBlank(v))
    .map(([k, v]) => {
      const text = stReadable(v, `${indent}  `)
      return `\n${indent}${stLabel(k)}:${text.startsWith('\n') ? text : ` ${text}`}`
    })
    .join('')
}

/** `stReadable` without the leading line break, for a whole field's text. */
export function stReadableText(value: unknown): string {
  return stReadable(value).replace(/^\n+/, '').trim()
}
