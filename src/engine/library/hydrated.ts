import crypto from 'node:crypto'
import type { HydratedHow, HydratedRef } from '@shared/types'

export function hydratedKey(entry: string, part: string | null): string {
  return `${entry}#${part ?? ''}`
}

export function hydratedHash(text: string): string {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 16)
}

/** Collects the entries a hydration filled in, so the turn that sent them can record what the model now holds. */
export class HydrationRecord {
  private refs = new Map<string, HydratedRef>()

  note(entry: string, part: string | null, text: string, how: HydratedHow, title?: string): void {
    const key = hydratedKey(entry, part)
    const had = this.refs.get(key)
    // A full copy is what the model holds, so it stands over a brief or a bare link of the same entry.
    if (had?.how === 'full' && how !== 'full') return
    this.refs.set(key, { entry, part, hash: hydratedHash(text), how, ...(title ? { title } : {}) })
  }

  list(): HydratedRef[] {
    return [...this.refs.values()]
  }
}

const HOWS: HydratedHow[] = ['full', 'brief', 'link']

/**
 * Read stored records back. Anything that is not a record Seven writes today is dropped, so a bad or older
 * file cannot reach the chat or the panel: records written before briefs were kept held full copies only,
 * which is what a missing `how` means.
 */
export function readRefs(value: unknown): HydratedRef[] {
  if (!Array.isArray(value)) return []
  const out: HydratedRef[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const ref = raw as Partial<HydratedRef>
    if (typeof ref.entry !== 'string' || !ref.entry || typeof ref.hash !== 'string' || !ref.hash) continue
    out.push({
      entry: ref.entry,
      part: typeof ref.part === 'string' && ref.part ? ref.part : null,
      hash: ref.hash,
      how: HOWS.includes(ref.how as HydratedHow) ? (ref.how as HydratedHow) : 'full',
      ...(typeof ref.title === 'string' && ref.title ? { title: ref.title } : {})
    })
  }
  return out
}

/** What the model still has in front of it, so the same entry is not filled in again while it is there and unchanged. */
export interface ContextMemory {
  /** The user's turns since this exact text was filled in, or null when it is not in context. */
  sentAgo(entry: string, part: string | null, hash: string): number | null
  /** Fewest turns before the same entry is filled in again. 0 fills it in every time. */
  cooldown: number
}

export function alreadyHeld(memory: ContextMemory | null | undefined, entry: string, part: string | null, text: string): boolean {
  if (!memory || memory.cooldown <= 0) return false
  const ago = memory.sentAgo(entry, part, hydratedHash(text))
  return ago !== null && ago < memory.cooldown
}
