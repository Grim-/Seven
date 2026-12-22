import type { GraphValue } from '@shared/graphTypes'
import { logicTagReaderRegistry } from './registry'

// Every file in defs/ registers the tag reader of one kind of thing.
import.meta.glob('./defs/*.ts', { eager: true })

/** The tags of a wired thing (a character, an Item, a World…), or null when nothing reads tags for its kind. */
export function tagsOfThing(thing: GraphValue, ctx: { worldId: string }): string[] | null {
  const type = thing.kind === 'ref' ? thing.refType : thing.kind
  const id = thing.kind === 'ref' || thing.kind === 'entity' ? thing.id : ''
  const reader = logicTagReaderRegistry.get(type)
  if (!reader) return null
  return id ? reader.read(id, ctx) : []
}
