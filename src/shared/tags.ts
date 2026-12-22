/** A tag as it is compared: trimmed and lower-cased. */
export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase()
}

/** A stored tag list, normalised and without repeats; anything that isn't a list is none. */
export function cleanTagList(raw: unknown): string[] {
  return [...new Set((Array.isArray(raw) ? raw : []).map((t) => normalizeTag(String(t))).filter(Boolean))]
}

/** A recipe's `tags = trap, hazard, piercing` line. */
export function parseTagList(raw: string): string[] {
  return cleanTagList(raw.split(','))
}

/** Tags as one line of an agent-facing description (`Tags: #trap #fire`); empty when there are none. */
export function tagLine(tags: readonly string[] | undefined): string {
  return tags?.length ? `Tags: ${tags.map((t) => `#${t}`).join(' ')}` : ''
}

/** Whether any tag contains the (lower-case) query. */
export function tagsMatch(tags: readonly string[] | undefined, query: string): boolean {
  return Boolean(tags?.some((t) => normalizeTag(t).includes(query)))
}

/** Tags as a recipe's `tags =` value. */
export function formatTagList(tags: readonly string[]): string {
  return cleanTagList(tags).join(', ')
}
