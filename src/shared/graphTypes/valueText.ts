import { graphTypeRegistry } from './types'
import { typeOfValue, type GraphValue } from './values'

const itself = (id: string): string => id

/** A number as people read it: at most two decimals. */
export const numberText = (n: number): string => String(Math.round(n * 100) / 100)

/** What a value is, in a few words: its type's own (`GraphTypeDef.describe`), else what its control would store. */
export function graphValueText(value: GraphValue, nameOf: (id: string) => string = itself): string {
  const def = graphTypeRegistry.get(typeOfValue(value).type)
  if (def?.describe) return def.describe(value, nameOf)
  const stored = def?.stored?.(value)
  if (typeof stored === 'string') return stored ? nameOf(stored) : 'Nothing'
  return def?.label ?? value.kind
}
