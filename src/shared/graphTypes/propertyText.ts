import { propertyValue, type GraphProperty } from './properties'
import { graphTypeRegistry } from './types'
import { graphValueText } from './valueText'

/** An id as words, for one nothing gives a name to: `builtin:mutate:cold-front` is Cold Front. */
export const idWords = (id: string): string =>
  (id.split(':').pop() ?? id).replace(/[_-]+/g, ' ').trim().replace(/(^|\s)\S/g, (c) => c.toUpperCase())

/** What a property starts as, in a few words; '' when it starts empty. `nameOf` names a stored id, where it can. */
export function propertyText(p: GraphProperty, nameOf: (id: string) => string | undefined = () => undefined): string {
  const value = propertyValue(p, undefined)
  if (!value || (value.kind === 'ref' && !value.id) || (value.kind === 'string' && !value.value.trim())) return ''
  return graphValueText(value, value.kind === 'ref' ? (id) => nameOf(id) ?? idWords(id) : undefined)
}

/** The entry kinds these properties name something of: where `nameOf` finds its names. */
export const propertyEntryKinds = (properties: readonly GraphProperty[]): string[] =>
  [...new Set(properties.flatMap((p) => graphTypeRegistry.get(p.type)?.names ?? []))].sort()
